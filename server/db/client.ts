import { MongoClient, type Db, type Document } from "mongodb";
import { getConfig } from "../config/env";
import { DatabaseUnavailableError } from "../utils/errors";
import { logger } from "../utils/logger";
import { createResilientDbWrapper, formatShortDbError } from "./resilience";
import type { DbStatusInfo } from "../../shared/types";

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
  if (!cfg.mongodbUri) {
    throw new DatabaseUnavailableError(
      "MONGODB_URI is not configured. MongoDB Atlas primary database is required."
    );
  }
  const mongoClient = new MongoClient(cfg.mongodbUri, {
    maxPoolSize: 25,
    minPoolSize: 0,
    maxIdleTimeMS: 30000,
    serverSelectionTimeoutMS: 15000,
    connectTimeoutMS: 10000,
    socketTimeoutMS: 30000,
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

function markAtlasUnavailable(reasonErr: unknown): DatabaseUnavailableError {
  const shortErr = formatShortDbError(reasonErr);
  lastAtlasError = shortErr;
  dbMode = "unavailable";
  dbInstance = null;
  logger.error("MongoDB Atlas unavailable", { error: shortErr });
  if (reasonErr instanceof DatabaseUnavailableError) {
    return reasonErr;
  }
  return new DatabaseUnavailableError(
    `Database connection unavailable: could not reach MongoDB Atlas (${shortErr}).`
  );
}

function buildResilientAtlasInstance(initialRawDb: DbLike): DbLike {
  return createResilientDbWrapper(
    initialRawDb,
    async () => {
      const staleClient = client;
      client = null;
      await closeClientQuietly(staleClient);

      const cfg = getConfig();
      if (!cfg.mongodbUri) {
        throw markAtlasUnavailable(new Error("MONGODB_URI is not configured."));
      }

      try {
        const { mongoClient, rawDb } = await connectAtlasRaw();
        client = mongoClient;
        dbMode = "atlas";
        lastAtlasError = null;
        logger.info("Reconnected to MongoDB Atlas database", { database: cfg.mongodbDbName });
        return rawDb;
      } catch (reconnectErr) {
        throw markAtlasUnavailable(reconnectErr);
      }
    },
    (err) => {
      const staleClient = client;
      client = null;
      void closeClientQuietly(staleClient);
      markAtlasUnavailable(err);
    }
  );
}

export async function connectToDatabase(): Promise<DbLike> {
  if (dbInstance) return dbInstance;
  if (connectPromise) return connectPromise;

  const cfg = getConfig();
  if (!cfg.mongodbUri) {
    throw markAtlasUnavailable(new Error("MONGODB_URI is not configured."));
  }

  dbMode = "connecting";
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
      client = null;
      throw markAtlasUnavailable(err);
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
  dbMode = "connecting";
  lastAtlasError = null;
  await closeClientQuietly(existing);
}
