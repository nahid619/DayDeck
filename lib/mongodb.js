// lib/mongodb.js
import { MongoClient } from "mongodb";

if (!process.env.MONGODB_URI) {
  throw new Error('Missing environment variable: "MONGODB_URI"');
}

const uri     = process.env.MONGODB_URI;
const options = {
  serverSelectionTimeoutMS: 10_000, // report an unreachable database after 10s, not 30s
};

// Cache the connection on `global` in ALL environments: Next.js hot-reloads
// modules in development, and in production every import must reuse the same
// client or the Atlas connection pool runs out under real traffic.
function getClient() {
  if (!global._mongoClientPromise) {
    global._mongoClientPromise = new MongoClient(uri, options).connect().catch(e => {
      // Don't cache a failed connection — let the next request try again
      global._mongoClientPromise = undefined;
      throw e;
    });
  }
  return global._mongoClientPromise;
}

export async function getDb() {
  const client = await getClient();
  return client.db("daydeck");
}

/**
 * Run several writes as all-or-nothing: if `work` throws, every write is undone.
 * Pass `{ session }` to each operation, and await them one at a time.
 *
 * MongoDB Atlas supports this on every tier. A plain local `mongod` does not;
 * there `work` runs without a transaction, unless `strict` is set.
 */
export async function withTransaction(work, { strict = false } = {}) {
  const client = await getClient();
  const db     = client.db("daydeck");
  try {
    return await client.withSession(session =>
      session.withTransaction(() => work(db, session))
    );
  } catch (e) {
    // The driver words this differently depending on whether a read or write came first
    const unsupported = /Transaction numbers are only allowed|does not support retryable writes/.test(e.message);
    if (!unsupported) throw e;
    if (strict) throw new Error("This needs MongoDB Atlas or a local replica set");
    console.warn("[mongodb] No transaction support here — writing without one");
    return work(db, undefined);
  }
}
