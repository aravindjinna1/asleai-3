import type { Document } from "mongodb";
import type { CollectionLike, CursorLike, DbLike } from "./client";

const TRANSIENT_NETWORK_NAMES = new Set([
  "MongoNetworkError",
  "MongoNetworkTimeoutError",
  "MongoServerSelectionError",
  "MongoTopologyClosedError",
  "MongoNotConnectedError",
  "MongoPoolClearedError",
  "MongoWaitQueueTimeoutError"
]);

const TRANSIENT_ERROR_CODES = new Set([
  "ECONNREFUSED",
  "ECONNRESET",
  "ETIMEDOUT",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "ENOTFOUND",
  "EPIPE",
  "EAI_AGAIN"
]);

const TRANSIENT_MESSAGE_RE =
  /ECONNREFUSED|ECONNRESET|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH|ENOTFOUND|Server selection timed out|Topology is closed|PoolClearedError|PoolClosedError|socket hang up|connection timed out|Client must be connected/i;

export function isMongoConnectivityError(err: unknown): boolean {
  let current: unknown = err;
  for (let depth = 0; depth < 5 && current; depth++) {
    if (typeof current !== "object") {
      if (typeof current === "string" && TRANSIENT_MESSAGE_RE.test(current)) return true;
      break;
    }
    const rec = current as {
      name?: unknown;
      code?: unknown;
      message?: unknown;
      cause?: unknown;
      reason?: unknown;
    };
    if (typeof rec.name === "string" && TRANSIENT_NETWORK_NAMES.has(rec.name)) return true;
    if (typeof rec.code === "string" && TRANSIENT_ERROR_CODES.has(rec.code)) return true;
    if (typeof rec.message === "string" && TRANSIENT_MESSAGE_RE.test(rec.message)) return true;
    current = rec.cause ?? rec.reason ?? null;
  }
  return false;
}

export function formatShortDbError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || "Unknown database error");
  return raw.split("\n")[0].trim() || "Unknown database error";
}

export function createResilientDbWrapper(
  initialRawDb: DbLike,
  recover: (err: unknown, failedDb: DbLike) => Promise<DbLike>,
  onUnrecoverableError?: (err: unknown) => void
): DbLike {
  let currentRawDb: DbLike = initialRawDb;
  let inflightRecovery: Promise<DbLike> | null = null;

  async function getRecoveredDb(err: unknown, failedDb: DbLike): Promise<DbLike> {
    if (failedDb !== currentRawDb) {
      return currentRawDb;
    }
    if (!inflightRecovery) {
      inflightRecovery = recover(err, failedDb)
        .then((nextDb) => {
          currentRawDb = nextDb;
          return nextDb;
        })
        .catch((recoverErr) => {
          onUnrecoverableError?.(recoverErr);
          throw recoverErr;
        })
        .finally(() => {
          inflightRecovery = null;
        });
    }
    return inflightRecovery;
  }

  async function runWithRecovery<T>(op: (db: DbLike) => Promise<T>): Promise<T> {
    const activeDb = currentRawDb;
    try {
      return await op(activeDb);
    } catch (err) {
      if (!isMongoConnectivityError(err)) throw err;
      const recoveredDb = await getRecoveredDb(err, activeDb);
      try {
        return await op(recoveredDb);
      } catch (retryErr) {
        if (isMongoConnectivityError(retryErr)) {
          onUnrecoverableError?.(retryErr);
        }
        throw retryErr;
      }
    }
  }

  return {
    async ping(): Promise<boolean> {
      return runWithRecovery((db) => db.ping());
    },

    collection<T extends Document = Document>(name: string): CollectionLike<T> {
      return {
        collectionName: name,

        createIndex(spec: Record<string, unknown>, options?: Record<string, unknown>) {
          return runWithRecovery((db) => db.collection<T>(name).createIndex(spec, options));
        },

        findOne(query?: Record<string, unknown>, options?: Record<string, unknown>) {
          return runWithRecovery((db) => db.collection<T>(name).findOne(query, options));
        },

        find(query?: Record<string, unknown>, options?: Record<string, unknown>): CursorLike<T> {
          const ops: Array<(cursor: CursorLike<T>) => CursorLike<T>> = [];
          const cursor: CursorLike<T> = {
            sort(sortSpec: Record<string, 1 | -1>) {
              ops.push((c) => c.sort(sortSpec));
              return cursor;
            },
            skip(n: number) {
              ops.push((c) => c.skip(n));
              return cursor;
            },
            limit(n: number) {
              ops.push((c) => c.limit(n));
              return cursor;
            },
            toArray() {
              return runWithRecovery((db) => {
                let targetCursor = db.collection<T>(name).find(query, options);
                for (const apply of ops) {
                  targetCursor = apply(targetCursor);
                }
                return targetCursor.toArray();
              });
            }
          };
          return cursor;
        },

        countDocuments(query?: Record<string, unknown>) {
          return runWithRecovery((db) => db.collection<T>(name).countDocuments(query));
        },

        insertOne(doc: Record<string, unknown>) {
          return runWithRecovery((db) => db.collection<T>(name).insertOne(doc));
        },

        updateOne(
          query: Record<string, unknown>,
          update: Record<string, unknown>,
          options?: Record<string, unknown>
        ) {
          return runWithRecovery((db) => db.collection<T>(name).updateOne(query, update, options));
        },

        updateMany(query: Record<string, unknown>, update: Record<string, unknown>) {
          return runWithRecovery((db) => db.collection<T>(name).updateMany(query, update));
        },

        findOneAndUpdate(
          query: Record<string, unknown>,
          update: Record<string, unknown>,
          options?: Record<string, unknown>
        ) {
          return runWithRecovery((db) =>
            db.collection<T>(name).findOneAndUpdate(query, update, options)
          );
        },

        deleteOne(query: Record<string, unknown>) {
          return runWithRecovery((db) => db.collection<T>(name).deleteOne(query));
        },

        deleteMany(query: Record<string, unknown>) {
          return runWithRecovery((db) => db.collection<T>(name).deleteMany(query));
        },

        aggregate<R = Document>(pipeline: Record<string, unknown>[]) {
          return {
            toArray() {
              return runWithRecovery((db) =>
                db.collection<T>(name).aggregate<R>(pipeline).toArray()
              );
            }
          };
        }
      };
    }
  };
}
