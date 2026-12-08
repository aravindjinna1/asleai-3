import test from "node:test";
import assert from "node:assert/strict";
import type { Document } from "mongodb";
import type { CollectionLike, CursorLike, DbLike } from "./client";
import { createResilientDbWrapper, isMongoConnectivityError } from "./resilience";

function makeFailingDb(errFactory: () => Error): DbLike {
  return {
    async ping() {
      throw errFactory();
    },
    collection<T extends Document = Document>(name: string): CollectionLike<T> {
      return {
        collectionName: name,
        async createIndex() {
          throw errFactory();
        },
        async findOne() {
          throw errFactory();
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
              throw errFactory();
            }
          };
          return cursor;
        },
        async countDocuments() {
          throw errFactory();
        },
        async insertOne() {
          throw errFactory();
        },
        async updateOne() {
          throw errFactory();
        },
        async updateMany() {
          throw errFactory();
        },
        async findOneAndUpdate() {
          throw errFactory();
        },
        async deleteOne() {
          throw errFactory();
        },
        async deleteMany() {
          throw errFactory();
        },
        aggregate<R = Document>() {
          return {
            async toArray(): Promise<R[]> {
              throw errFactory();
            }
          };
        }
      };
    }
  };
}

function makeHealthyDb(label: string): DbLike {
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
          return { _id: "u1", source: label, collection: name } as unknown as T;
        },
        find() {
          const mods: string[] = [];
          const cursor: CursorLike<T> = {
            sort(spec) {
              mods.push(`sort:${Object.keys(spec).join(",")}`);
              return cursor;
            },
            skip(n) {
              mods.push(`skip:${n}`);
              return cursor;
            },
            limit(n) {
              mods.push(`limit:${n}`);
              return cursor;
            },
            async toArray() {
              return [{ _id: "doc1", source: label, mods }] as unknown as T[];
            }
          };
          return cursor;
        },
        async countDocuments() {
          return 3;
        },
        async insertOne() {
          return { insertedId: "id-1" };
        },
        async updateOne() {
          return { matchedCount: 1, modifiedCount: 1 };
        },
        async updateMany() {
          return { matchedCount: 2, modifiedCount: 2 };
        },
        async findOneAndUpdate() {
          return { _id: "u1", source: label } as unknown as T;
        },
        async deleteOne() {
          return { deletedCount: 1 };
        },
        async deleteMany() {
          return { deletedCount: 2 };
        },
        aggregate<R = Document>() {
          return {
            async toArray(): Promise<R[]> {
              return [{ _id: "deepai", count: 1, source: label }] as unknown as R[];
            }
          };
        }
      };
    }
  };
}

test("isMongoConnectivityError detects ECONNREFUSED and nested causes while ignoring duplicate key errors", () => {
  const refused = Object.assign(new Error("connect ECONNREFUSED 159.41.183.93:27017"), {
    name: "MongoNetworkError",
    code: "ECONNREFUSED"
  });
  assert.equal(isMongoConnectivityError(refused), true);

  const wrappedCause = new Error("Topology error", {
    cause: new Error("connect ECONNREFUSED 159.41.183.93:27017")
  });
  assert.equal(isMongoConnectivityError(wrappedCause), true);

  const dupKey = Object.assign(new Error("E11000 duplicate key error collection"), {
    name: "MongoServerError",
    code: 11000
  });
  assert.equal(isMongoConnectivityError(dupKey), false);
});

test("createResilientDbWrapper recovers concurrently from ECONNREFUSED without failing parallel requests", async () => {
  const brokenDb = makeFailingDb(() =>
    Object.assign(new Error("connect ECONNREFUSED 159.41.183.93:27017"), {
      name: "MongoNetworkError",
      code: "ECONNREFUSED"
    })
  );
  const recoveredAtlasDb = makeHealthyDb("reconnected-atlas");

  let recoverCalls = 0;
  const db = createResilientDbWrapper(brokenDb, async () => {
    recoverCalls += 1;
    await new Promise((r) => setTimeout(r, 15));
    return recoveredAtlasDb;
  });

  // Simulate the exact 5 concurrent API calls from the error trace
  const [settingsRes, meRes, chatsRes, chatsCount, bookmarksRes] = await Promise.all([
    db.collection("users").findOne({ _id: "1" }),
    db.collection("templates").findOne({ userId: "1" }),
    db.collection("chats").find({ userId: "1" }).sort({ updatedAt: -1 }).skip(0).limit(100).toArray(),
    db.collection("chats").countDocuments({ userId: "1" }),
    db.collection("bookmarks").find({ userId: "1" }).sort({ createdAt: -1 }).limit(100).toArray()
  ]);

  assert.equal(recoverCalls, 1);
  assert.equal((settingsRes as { source?: string })?.source, "reconnected-atlas");
  assert.equal((meRes as { source?: string })?.source, "reconnected-atlas");
  assert.deepEqual((chatsRes[0] as { mods?: string[] }).mods, [
    "sort:updatedAt",
    "skip:0",
    "limit:100"
  ]);
  assert.equal(chatsCount, 3);
  assert.equal((bookmarksRes[0] as { source?: string }).source, "reconnected-atlas");
});

test("createResilientDbWrapper rejects without local fallback when Atlas reconnect also fails", async () => {
  const brokenDb1 = makeFailingDb(() => new Error("connect ECONNREFUSED 159.41.183.93:27017"));
  const brokenDb2 = makeFailingDb(() => new Error("connect ECONNREFUSED 159.41.183.93:27017"));

  let recoverCalls = 0;
  let unrecoverableCalls = 0;
  const db = createResilientDbWrapper(
    brokenDb1,
    async () => {
      recoverCalls += 1;
      return brokenDb2;
    },
    () => {
      unrecoverableCalls += 1;
    }
  );

  await assert.rejects(() => db.collection("chats").aggregate([]).toArray(), /ECONNREFUSED/);
  assert.equal(recoverCalls, 1);
  assert.equal(unrecoverableCalls, 1);
});

test("createResilientDbWrapper notifies onUnrecoverableError when recover itself throws", async () => {
  const brokenDb = makeFailingDb(() => new Error("Server selection timed out after 15000 ms"));
  let unrecoverableCalls = 0;

  const db = createResilientDbWrapper(
    brokenDb,
    async () => {
      throw new Error("MongoDB Atlas unreachable");
    },
    () => {
      unrecoverableCalls += 1;
    }
  );

  await assert.rejects(() => db.collection("users").insertOne({ email: "a@b.com" }), /unreachable/);
  assert.equal(unrecoverableCalls, 1);
});

test("createResilientDbWrapper rethrows application-level errors without switching to fallback", async () => {
  const dupDb = makeFailingDb(() =>
    Object.assign(new Error("E11000 duplicate key error"), {
      name: "MongoServerError",
      code: 11000
    })
  );
  let recoverCalls = 0;
  const db = createResilientDbWrapper(dupDb, async () => {
    recoverCalls += 1;
    return makeHealthyDb("unexpected");
  });

  await assert.rejects(() => db.collection("users").insertOne({ email: "a@b.com" }), /E11000/);
  assert.equal(recoverCalls, 0);
});
