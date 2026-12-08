import { describe, expect, it } from "vitest";
import type { NextFunction, Request, Response } from "express";
import type { Document } from "mongodb";
import type { CollectionLike, CursorLike, DbLike } from "@/server/db/client";
import { createResilientDbWrapper, isMongoConnectivityError } from "@/server/db/resilience";
import { DatabaseUnavailableError, errorMiddleware } from "@/server/utils/errors";

function makeErrorDb(makeErr: () => Error): DbLike {
  return {
    async ping() {
      throw makeErr();
    },
    collection<T extends Document = Document>(name: string): CollectionLike<T> {
      return {
        collectionName: name,
        async createIndex() {
          throw makeErr();
        },
        async findOne() {
          throw makeErr();
        },
        find() {
          const cursor: CursorLike<T> = {
            sort() {
              return cursor;
            },
            skip() {
              return cursor;
            },
            limit() {
              return cursor;
            },
            async toArray() {
              throw makeErr();
            }
          };
          return cursor;
        },
        async countDocuments() {
          throw makeErr();
        },
        async insertOne() {
          throw makeErr();
        },
        async updateOne() {
          throw makeErr();
        },
        async updateMany() {
          throw makeErr();
        },
        async findOneAndUpdate() {
          throw makeErr();
        },
        async deleteOne() {
          throw makeErr();
        },
        async deleteMany() {
          throw makeErr();
        },
        aggregate<R = Document>() {
          return {
            async toArray(): Promise<R[]> {
              throw makeErr();
            }
          };
        }
      };
    }
  };
}

function makeOkDb(tag: string): DbLike {
  return {
    async ping() {
      return true;
    },
    collection<T extends Document = Document>(name: string): CollectionLike<T> {
      return {
        collectionName: name,
        async createIndex() {
          return name;
        },
        async findOne() {
          return { _id: "1", tag } as unknown as T;
        },
        find() {
          const cursor: CursorLike<T> = {
            sort() {
              return cursor;
            },
            skip() {
              return cursor;
            },
            limit() {
              return cursor;
            },
            async toArray() {
              return [{ _id: "1", tag }] as unknown as T[];
            }
          };
          return cursor;
        },
        async countDocuments() {
          return 1;
        },
        async insertOne() {
          return { insertedId: "1" };
        },
        async updateOne() {
          return { matchedCount: 1, modifiedCount: 1 };
        },
        async updateMany() {
          return { matchedCount: 1, modifiedCount: 1 };
        },
        async findOneAndUpdate() {
          return { _id: "1", tag } as unknown as T;
        },
        async deleteOne() {
          return { deletedCount: 1 };
        },
        async deleteMany() {
          return { deletedCount: 1 };
        },
        aggregate<R = Document>() {
          return {
            async toArray(): Promise<R[]> {
              return [{ _id: "deepai", tag }] as unknown as R[];
            }
          };
        }
      };
    }
  };
}

describe("database connectivity resilience", () => {
  it("detects MongoNetworkError ECONNREFUSED and ignores validation/duplicate errors", () => {
    expect(
      isMongoConnectivityError(new Error("connect ECONNREFUSED 159.41.183.93:27017"))
    ).toBe(true);
    expect(
      isMongoConnectivityError(
        Object.assign(new Error("E11000 duplicate key error"), { code: 11000 })
      )
    ).toBe(false);
  });

  it("recovers seamlessly from mid-session ECONNREFUSED across parallel endpoints", async () => {
    const failing = makeErrorDb(() => new Error("connect ECONNREFUSED 159.41.183.93:27017"));
    const healthy = makeOkDb("recovered");
    let attempts = 0;

    const db = createResilientDbWrapper(failing, async () => {
      attempts += 1;
      return healthy;
    });

    const [u, s, c, b] = await Promise.all([
      db.collection("users").findOne({}),
      db.collection("templates").findOne({}),
      db.collection("chats").find({}).sort({ updatedAt: -1 }).limit(100).toArray(),
      db.collection("bookmarks").find({}).sort({ createdAt: -1 }).limit(100).toArray()
    ]);

    expect(attempts).toBe(1);
    expect((u as { tag?: string })?.tag).toBe("recovered");
    expect((s as { tag?: string })?.tag).toBe("recovered");
    expect((c[0] as { tag?: string })?.tag).toBe("recovered");
    expect((b[0] as { tag?: string })?.tag).toBe("recovered");
  });

  it("rejects without local fallback when Atlas reconnect also fails", async () => {
    const fail1 = makeErrorDb(() => new Error("connect ECONNREFUSED 159.41.183.93:27017"));
    const fail2 = makeErrorDb(() => new Error("connect ECONNREFUSED 159.41.183.93:27017"));
    let attempts = 0;
    let failureCallbackCount = 0;

    const db = createResilientDbWrapper(
      fail1,
      async () => {
        attempts += 1;
        return fail2;
      },
      () => {
        failureCallbackCount += 1;
      }
    );

    await expect(db.collection("users").findOne({})).rejects.toThrow(/ECONNREFUSED/);
    expect(attempts).toBe(1);
    expect(failureCallbackCount).toBe(1);
  });

  it("maps DatabaseUnavailableError and Mongo connectivity errors to HTTP 503 DB_UNAVAILABLE", () => {
    const captureRes = () => {
      let statusCode = 200;
      let payload: unknown = null;
      const res = {
        headersSent: false,
        status(code: number) {
          statusCode = code;
          return res;
        },
        json(body: unknown) {
          payload = body;
          return res;
        }
      } as unknown as Response;
      return { res, getResult: () => ({ statusCode, payload }) };
    };

    const req = { headers: {}, originalUrl: "/api/auth/register" } as unknown as Request;
    const next = (() => {}) as NextFunction;

    const first = captureRes();
    errorMiddleware(new DatabaseUnavailableError(), req, first.res, next);
    expect(first.getResult().statusCode).toBe(503);
    expect((first.getResult().payload as { code?: string })?.code).toBe("DB_UNAVAILABLE");

    const second = captureRes();
    errorMiddleware(
      new Error("Server selection timed out after 15000 ms"),
      req,
      second.res,
      next
    );
    expect(second.getResult().statusCode).toBe(503);
    expect((second.getResult().payload as { code?: string })?.code).toBe("DB_UNAVAILABLE");
  });
});
