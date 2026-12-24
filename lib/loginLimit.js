// lib/loginLimit.js
// Login rate limit kept in MongoDB, so every Vercel instance shares one count.
// (An in-memory Map is separate per instance and is lost on each cold start.)

import { createHmac } from "crypto";
import { getDb }      from "./mongodb.js";

const MAX_ATTEMPTS = 10;
const WINDOW_MS    = 15 * 60_000;

// Store a keyed hash rather than the visitor's raw IP address
const keyFor = (ip) =>
  createHmac("sha256", process.env.NEXTAUTH_SECRET || "").update(ip).digest("hex");

async function attempts() {
  const col = (await getDb()).collection("login_attempts");
  // MongoDB deletes each record by itself once its window has passed
  global._loginLimitIndex ??= col
    .createIndex({ resetAt: 1 }, { expireAfterSeconds: 0 })
    .catch(() => { global._loginLimitIndex = undefined; });
  return col;
}

/** Count this attempt. Returns true if the address is over the limit. */
export async function isLoginBlocked(ip) {
  const col    = await attempts();
  const now    = new Date();
  const active = { $gt: ["$resetAt", now] };

  // One atomic step, so parallel guesses cannot slip past the count
  const hit = () => col.findOneAndUpdate(
    { _id: keyFor(ip) },
    [{ $set: {
      count:   { $cond: [active, { $add: ["$count", 1] }, 1] },
      resetAt: { $cond: [active, "$resetAt", new Date(now.getTime() + WINDOW_MS)] },
    } }],
    { upsert: true, returnDocument: "after" }
  );

  // Two first attempts at the same moment can both try to insert; retry once
  const record = await hit().catch(e => { if (e.code === 11000) return hit(); throw e; });
  return record.count > MAX_ATTEMPTS;
}

/** Forget earlier failures after a successful login. */
export async function clearLoginAttempts(ip) {
  await (await attempts()).deleteOne({ _id: keyFor(ip) });
}
