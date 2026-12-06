import { MongoClient, ObjectId, type Collection, type Db, type Document } from "mongodb";
import fs from "fs";
import path from "path";
import { getConfig } from "../config/env";
import { logger } from "../utils/logger";
import { createResilientDbWrapper, formatShortDbError } from "./resilience";
import type { DbStatusInfo } from "../../shared/types";

const LOCAL_FALLBACK_FILE = path.join(process.cwd(), "data", "local-db.json");

let client: MongoClient | null = null;
let dbInstance: DbLike | null = null;
let connectPromise: Promise<DbLike> | null = null;
let dbMode: DbStatusInfo["mode"] = "connecting";
let lastAtlasError: string | null = null;

export interface DbLike {
  collection<T extends Document = Document>(name: string): CollectionLike<T>;
  ping(): Promise<boolean>;
}

export interface CursorLike<T> {
  sort(sortSpec: Record<string, 1 | -1>): CursorLike<T>;
  skip(n: number): CursorLike<T>;
  limit(n: number): CursorLike<T>;
  toArray(): Promise<T[]>;
}

export interface CollectionLike<T extends Document = Document> {
  collectionName: string;
  createIndex(spec: Record<string, unknown>, options?: Record<string, unknown>): Promise<unknown>;
  findOne(query?: Record<string, unknown>, options?: Record<string, unknown>): Promise<T | null>;
  find(query?: Record<string, unknown>, options?: Record<string, unknown>): CursorLike<T>;
  countDocuments(query?: Record<string, unknown>): Promise<number>;
  insertOne(doc: Record<string, unknown>): Promise<{ insertedId: unknown }>;
  updateOne(
    query: Record<string, unknown>,
    update: Record<string, unknown>,
    options?: Record<string, unknown>
  ): Promise<{ matchedCount: number; modifiedCount: number; upsertedCount?: number; upsertedId?: unknown }>;
  updateMany(
    query: Record<string, unknown>,
    update: Record<string, unknown>
  ): Promise<{ matchedCount: number; modifiedCount: number }>;
  findOneAndUpdate(
    query: Record<string, unknown>,
    update: Record<string, unknown>,
    options?: Record<string, unknown>
  ): Promise<T | null>;
  deleteOne(query: Record<string, unknown>): Promise<{ deletedCount: number }>;
  deleteMany(query: Record<string, unknown>): Promise<{ deletedCount: number }>;
  aggregate<R = Document>(pipeline: Record<string, unknown>[]): { toArray(): Promise<R[]> };
}

function toPlainComparable(val: unknown): unknown {
  if (val instanceof ObjectId) return val.toHexString();
  if (val instanceof Date) return val.getTime();
  return val;
}

function matchesQuery(doc: Record<string, unknown>, query: Record<string, unknown> = {}): boolean {
  for (const [key, cond] of Object.entries(query)) {
    if (key === "$or" && Array.isArray(cond)) {
      if (!cond.some((sub) => matchesQuery(doc, sub as Record<string, unknown>))) return false;
      continue;
    }
    const docVal = doc[key];
    if (cond && typeof cond === "object" && !(cond instanceof Date) && !(cond instanceof ObjectId)) {
      const condObj = cond as Record<string, unknown>;
      if ("$gt" in condObj) {
        if (!(Number(toPlainComparable(docVal)) > Number(toPlainComparable(condObj.$gt)))) return false;
      }
      if ("$lt" in condObj) {
        if (!(Number(toPlainComparable(docVal)) < Number(toPlainComparable(condObj.$lt)))) return false;
      }
      if ("$in" in condObj && Array.isArray(condObj.$in)) {
        const plainVal = toPlainComparable(docVal);
        if (!condObj.$in.some((item) => toPlainComparable(item) === plainVal)) return false;
      }
      if ("$regex" in condObj) {
        const flags = typeof condObj.$options === "string" ? condObj.$options : "";
        const re = condObj.$regex instanceof RegExp ? condObj.$regex : new RegExp(String(condObj.$regex), flags);
        if (!re.test(String(docVal || ""))) return false;
      }
      continue;
    }
    if (toPlainComparable(docVal) !== toPlainComparable(cond)) return false;
  }
  return true;
}

function applyProjection<T extends Record<string, unknown>>(
  doc: T | null,
  projection?: Record<string, unknown>
): T | null {
  if (!doc) return null;
  const copy: Record<string, unknown> = { ...doc };
  const msgProj = projection?.messages as { $slice?: number } | undefined;
  if (Array.isArray(copy.messages) && msgProj?.$slice !== undefined) {
    const s = msgProj.$slice;
    copy.messages = s < 0 ? copy.messages.slice(s) : copy.messages.slice(0, s);
  }
  if (!projection) return copy as T;
  const keys = Object.keys(projection);
  const isExclusion = keys.some((k) => projection[k] === 0);
  if (isExclusion) {
    for (const k of keys) {
      if (projection[k] === 0) delete copy[k];
    }
    return copy as T;
  }
  const out: Record<string, unknown> = { _id: copy._id };
  for (const k of keys) {
    if (projection[k] && k in copy) out[k] = copy[k];
  }
  return out as T;
}

function reviveDates<T>(obj: T): T {
  if (!obj || typeof obj !== "object") return obj;
  if (Array.isArray(obj)) return obj.map(reviveDates) as unknown as T;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    if (
      (k === "createdAt" || k === "updatedAt" || k === "expiresAt" || k === "lastLoginAt" || k === "usedAt") &&
      typeof v === "string"
    ) {
      const d = new Date(v);
      out[k] = Number.isNaN(d.getTime()) ? v : d;
    } else if (v && typeof v === "object") {
      out[k] = reviveDates(v);
    } else {
      out[k] = v;
    }
  }
  return out as T;
}

function createLocalDbFallback(): DbLike {
  try {
    fs.mkdirSync(path.dirname(LOCAL_FALLBACK_FILE), { recursive: true });
  } catch {
    // Non-fatal in read-only container filesystems
  }
  const store: Record<string, Record<string, unknown>[]> = {
    users: [],
    password_resets: [],
    refresh_tokens: [],
    chats: [],
    templates: [],
    bookmarks: [],
    contacts: [],
    pricing_cards: [],
    coupons: [],
    payments: [],
    payment_orders: [],
    subscriptions: [],
    webhook_logs: [],
    product_config: [],
    admin_activity: [],
    desktop_releases: [],
    user_usage: [],
    reviews: []
  };

  if (fs.existsSync(LOCAL_FALLBACK_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(LOCAL_FALLBACK_FILE, "utf8")) as Record<string, unknown[]>;
      for (const key of Object.keys(store)) {
        if (Array.isArray(parsed[key])) {
          store[key] = reviveDates(parsed[key] as Record<string, unknown>[]);
        }
      }
    } catch {
      // Ignore corrupt fallback file
    }
  }

  function persist(): void {
    try {
      fs.writeFileSync(LOCAL_FALLBACK_FILE, JSON.stringify(store, null, 2), "utf8");
    } catch {
      // Non-fatal in read-only environments
    }
  }

  function makeCollection<T extends Document = Document>(name: string): CollectionLike<T> {
    if (!Array.isArray(store[name])) store[name] = [];
    return {
      collectionName: name,
      async createIndex() {
        return name;
      },
      async findOne(query = {}, options = {}) {
        const found = store[name].find((d) => matchesQuery(d, query));
        return found ? (applyProjection(found, options.projection as Record<string, unknown>) as T) : null;
      },
      find(query = {}, options = {}) {
        let rows = store[name].filter((d) => matchesQuery(d, query));
        const cursor: CursorLike<T> = {
          sort(sortSpec = {}) {
            const entries = Object.entries(sortSpec);
            rows = [...rows].sort((a, b) => {
              for (const [k, dir] of entries) {
                const av = Number(toPlainComparable(a[k]) || 0);
                const bv = Number(toPlainComparable(b[k]) || 0);
                if (av < bv) return -1 * dir;
                if (av > bv) return 1 * dir;
              }
              return 0;
            });
            return cursor;
          },
          skip(n: number) {
            rows = rows.slice(Math.max(0, n));
            return cursor;
          },
          limit(n: number) {
            rows = rows.slice(0, Math.max(0, n));
            return cursor;
          },
          async toArray() {
            return rows.map(
              (r) => applyProjection(r, options.projection as Record<string, unknown>) as T
            );
          }
        };
        return cursor;
      },
      async countDocuments(query = {}) {
        return store[name].filter((d) => matchesQuery(d, query)).length;
      },
      async insertOne(doc) {
        const _id = doc._id ? String(doc._id) : new ObjectId().toHexString();
        const saved = { ...doc, _id };
        store[name].push(saved);
        persist();
        return { insertedId: _id };
      },
      async updateOne(query, update, options = {}) {
        let doc = store[name].find((d) => matchesQuery(d, query));
        if (!doc) {
          if (!options.upsert) return { matchedCount: 0, modifiedCount: 0 };
          doc = {
            _id: new ObjectId().toHexString(),
            ...query,
            ...((update.$setOnInsert as Record<string, unknown>) || {}),
            ...((update.$set as Record<string, unknown>) || {})
          };
          if (update.$inc) {
            for (const [k, val] of Object.entries(update.$inc as Record<string, unknown>)) {
              const parts = k.split(".");
              let target: Record<string, unknown> = doc;
              for (let i = 0; i < parts.length - 1; i++) {
                const seg = parts[i]!;
                if (!target[seg] || typeof target[seg] !== "object") {
                  target[seg] = {};
                }
                target = target[seg] as Record<string, unknown>;
              }
              const leaf = parts[parts.length - 1]!;
              target[leaf] = Number(target[leaf] || 0) + Number(val || 0);
            }
          }
          store[name].push(doc);
          persist();
          return { matchedCount: 0, modifiedCount: 0, upsertedCount: 1, upsertedId: doc._id };
        }
        if (update.$set) Object.assign(doc, update.$set);
        if (update.$inc) {
          for (const [k, val] of Object.entries(update.$inc as Record<string, unknown>)) {
            const parts = k.split(".");
            let target: Record<string, unknown> = doc;
            for (let i = 0; i < parts.length - 1; i++) {
              const seg = parts[i]!;
              if (!target[seg] || typeof target[seg] !== "object") {
                target[seg] = {};
              }
              target = target[seg] as Record<string, unknown>;
            }
            const leaf = parts[parts.length - 1]!;
            target[leaf] = Number(target[leaf] || 0) + Number(val || 0);
          }
        }
        if (update.$push) {
          for (const [k, val] of Object.entries(update.$push as Record<string, unknown>)) {
            if (!Array.isArray(doc[k])) doc[k] = [];
            (doc[k] as unknown[]).push(val);
          }
        }
        persist();
        return { matchedCount: 1, modifiedCount: 1 };
      },
      async updateMany(query, update) {
        let count = 0;
        for (const doc of store[name]) {
          if (matchesQuery(doc, query)) {
            if (update.$set) Object.assign(doc, update.$set);
            count++;
          }
        }
        if (count > 0) persist();
        return { matchedCount: count, modifiedCount: count };
      },
      async findOneAndUpdate(query, update, options = {}) {
        const doc = store[name].find((d) => matchesQuery(d, query));
        if (!doc) return null;
        if (update.$set) Object.assign(doc, update.$set);
        persist();
        return applyProjection(doc, options.projection as Record<string, unknown>) as T;
      },
      async deleteOne(query) {
        const idx = store[name].findIndex((d) => matchesQuery(d, query));
        if (idx === -1) return { deletedCount: 0 };
        store[name].splice(idx, 1);
        persist();
        return { deletedCount: 1 };
      },
      async deleteMany(query) {
        const before = store[name].length;
        store[name] = store[name].filter((d) => !matchesQuery(d, query));
        const deletedCount = before - store[name].length;
        if (deletedCount > 0) persist();
        return { deletedCount };
      },
      aggregate<R = Document>(pipeline: Record<string, unknown>[]) {
        return {
          async toArray(): Promise<R[]> {
            let rows = [...store[name]];
            for (const stage of pipeline) {
              if (stage.$match) {
                rows = rows.filter((d) => matchesQuery(d, stage.$match as Record<string, unknown>));
              } else if (stage.$group) {
                const grp = stage.$group as Record<string, unknown>;
                const idExpr = grp._id;
                const buckets = new Map<string, Record<string, unknown>>();
                for (const row of rows) {
                  const keyVal =
                    typeof idExpr === "string" && idExpr.startsWith("$")
                      ? String(row[idExpr.slice(1)] ?? "unknown")
                      : "all";
                  if (!buckets.has(keyVal)) {
                    const init: Record<string, unknown> = {
                      _id: idExpr === null ? null : keyVal
                    };
                    for (const [field, op] of Object.entries(grp)) {
                      if (field === "_id") continue;
                      if (op && typeof op === "object" && "$sum" in op) init[field] = 0;
                    }
                    buckets.set(keyVal, init);
                  }
                  const bucket = buckets.get(keyVal)!;
                  for (const [field, op] of Object.entries(grp)) {
                    if (field === "_id" || !op || typeof op !== "object") continue;
                    const opObj = op as Record<string, unknown>;
                    if ("$sum" in opObj) {
                      const sumArg = opObj.$sum;
                      if (typeof sumArg === "number") {
                        bucket[field] = Number(bucket[field] || 0) + sumArg;
                      } else if (sumArg && typeof sumArg === "object" && "$size" in sumArg) {
                        const arrField = String((sumArg as Record<string, unknown>).$size || "");
                        if (arrField.startsWith("$")) {
                          const val = row[arrField.slice(1)];
                          bucket[field] = Number(bucket[field] || 0) + (Array.isArray(val) ? val.length : 0);
                        }
                      }
                    }
                  }
                }
                rows = Array.from(buckets.values());
              } else if (stage.$sort) {
                const entries = Object.entries(stage.$sort as Record<string, number>);
                rows.sort((a, b) => {
                  for (const [k, dir] of entries) {
                    const av = Number(a[k] || 0);
                    const bv = Number(b[k] || 0);
                    if (av < bv) return -1 * dir;
                    if (av > bv) return 1 * dir;
                  }
                  return 0;
                });
              }
            }
            return rows as unknown as R[];
          }
        };
      }
    };
  }

  return {
    collection: (name) => makeCollection(name),
    async ping() {
      return true;
    }
  };
}

function wrapMongoDb(db: Db): DbLike {
  return {
    collection<T extends Document = Document>(name: string): CollectionLike<T> {
      return db.collection<T>(name) as unknown as CollectionLike<T>;
    },
    async ping() {
      await db.command({ ping: 1 });
      return true;
    }
  };
}

async function closeClientQuietly(targetClient: MongoClient | null): Promise<void> {
  if (!targetClient) return;
  try {
    await targetClient.close();
  } catch {
    // Ignore close error
  }
}

async function ensureAtlasIndexes(db: Db): Promise<void> {
  await Promise.all([
    db.collection("users").createIndex({ email: 1 }, { unique: true }),
    db.collection("users").createIndex({ firebaseUid: 1 }, { sparse: true }),
    db.collection("password_resets").createIndex({ tokenHash: 1 }, { unique: true }),
    db.collection("password_resets").createIndex({ userId: 1 }),
    db.collection("password_resets").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db.collection("refresh_tokens").createIndex({ tokenHash: 1 }, { unique: true }),
    db.collection("refresh_tokens").createIndex({ userId: 1 }),
    db.collection("refresh_tokens").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db.collection("chats").createIndex({ userId: 1, updatedAt: -1 }),
    db.collection("templates").createIndex({ userId: 1 }, { unique: true }),
    db.collection("bookmarks").createIndex({ userId: 1, createdAt: -1 }),
    db.collection("bookmarks").createIndex({ userId: 1, topic: 1, createdAt: -1 }),
    db.collection("contacts").createIndex({ createdAt: -1 }),
    db.collection("contacts").createIndex({ email: 1, createdAt: -1 }),
    db.collection("pricing_cards").createIndex({ id: 1 }, { unique: true }),
    db.collection("pricing_cards").createIndex({ sortOrder: 1 }),
    db.collection("coupons").createIndex({ code: 1 }, { unique: true }),
    db.collection("payments").createIndex({ transactionId: 1 }, { unique: true }),
    db.collection("payments").createIndex({ userId: 1, createdAt: -1 }),
    db.collection("payments").createIndex({ status: 1, createdAt: -1 }),
    db.collection("payment_orders").createIndex({ razorpayOrderId: 1 }, { unique: true }),
    db.collection("payment_orders").createIndex({ createdAt: -1 }),
    db.collection("subscriptions").createIndex({ userId: 1, createdAt: -1 }),
    db.collection("subscriptions").createIndex({ status: 1, currentPeriodEnd: 1 }),
    db.collection("webhook_logs").createIndex({ createdAt: -1 }),
    db.collection("product_config").createIndex({ key: 1 }, { unique: true }),
    db.collection("admin_activity").createIndex({ createdAt: -1 }),
    db.collection("desktop_releases").createIndex({ version: 1, channel: 1 }, { unique: true }),
    db.collection("desktop_releases").createIndex({ isLatest: 1, createdAt: -1 }),
    db.collection("user_usage").createIndex({ userId: 1 }, { unique: true }),
    db.collection("reviews").createIndex({ createdAt: -1 }),
    db.collection("reviews").createIndex({ status: 1, createdAt: -1 })
  ]);
}

async function connectAtlasRaw(): Promise<{ mongoClient: MongoClient; rawDb: DbLike }> {
  const cfg = getConfig();
  const mongoClient = new MongoClient(cfg.mongodbUri, {
    maxPoolSize: 25,
    minPoolSize: 0,
    maxIdleTimeMS: 30000,
    serverSelectionTimeoutMS: 5000,
    connectTimeoutMS: 5000,
    socketTimeoutMS: 15000,
    retryReads: true,
    retryWrites: true
  });
  try {
    await mongoClient.connect();
    const db = mongoClient.db(cfg.mongodbDbName);
    await db.command({ ping: 1 });
    await ensureAtlasIndexes(db);
    return { mongoClient, rawDb: wrapMongoDb(db) };
  } catch (err) {
    await closeClientQuietly(mongoClient);
    throw err;
  }
}

function activateFallback(reasonErr: unknown): DbLike {
  const shortErr = formatShortDbError(reasonErr);
  lastAtlasError = shortErr;
  dbMode = "local-fallback";
  logger.warn("MongoDB Atlas unreachable; using local persistent store", { error: shortErr });
  const fallback = createLocalDbFallback();
  dbInstance = fallback;
  return fallback;
}

function buildResilientAtlasInstance(initialRawDb: DbLike): DbLike {
  return createResilientDbWrapper(initialRawDb, async (err, _failedDb, forceFallback) => {
    const staleClient = client;
    client = null;
    await closeClientQuietly(staleClient);

    if (forceFallback || !getConfig().mongodbUri) {
      return activateFallback(err);
    }

    try {
      const cfg = getConfig();
      const { mongoClient, rawDb } = await connectAtlasRaw();
      client = mongoClient;
      dbMode = "atlas";
      lastAtlasError = null;
      logger.info("Reconnected to MongoDB Atlas database", { database: cfg.mongodbDbName });
      return rawDb;
    } catch (reconnectErr) {
      return activateFallback(reconnectErr);
    }
  });
}

export async function connectToDatabase(): Promise<DbLike> {
  if (dbInstance) return dbInstance;
  if (connectPromise) return connectPromise;

  const cfg = getConfig();
  if (!cfg.mongodbUri) {
    dbMode = "local-fallback";
    lastAtlasError = "MONGODB_URI is not configured.";
    dbInstance = createLocalDbFallback();
    return dbInstance;
  }

  connectPromise = (async () => {
    try {
      const { mongoClient, rawDb } = await connectAtlasRaw();
      client = mongoClient;
      dbMode = "atlas";
      lastAtlasError = null;
      dbInstance = buildResilientAtlasInstance(rawDb);
      logger.info("Connected to MongoDB Atlas database", { database: cfg.mongodbDbName });
      return dbInstance;
    } catch (err) {
      return activateFallback(err);
    } finally {
      connectPromise = null;
    }
  })();

  return connectPromise;
}

export async function getCollections() {
  const db = await connectToDatabase();
  return {
    db,
    users: db.collection("users"),
    passwordResets: db.collection("password_resets"),
    refreshTokens: db.collection("refresh_tokens"),
    chats: db.collection("chats"),
    templates: db.collection("templates"),
    bookmarks: db.collection("bookmarks"),
    contacts: db.collection("contacts"),
    pricingCards: db.collection("pricing_cards"),
    coupons: db.collection("coupons"),
    payments: db.collection("payments"),
    paymentOrders: db.collection("payment_orders"),
    subscriptions: db.collection("subscriptions"),
    webhookLogs: db.collection("webhook_logs"),
    productConfig: db.collection("product_config"),
    adminActivity: db.collection("admin_activity"),
    desktopReleases: db.collection("desktop_releases"),
    userUsage: db.collection("user_usage"),
    reviews: db.collection("reviews")
  };
}

export function getDbStatus(): DbStatusInfo {
  return {
    mode: dbMode,
    database: getConfig().mongodbDbName,
    atlasError: lastAtlasError
  };
}

export async function closeDatabase(): Promise<void> {
  const existing = client;
  client = null;
  dbInstance = null;
  connectPromise = null;
  await closeClientQuietly(existing);
}
