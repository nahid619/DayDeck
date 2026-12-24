// app/api/restore/route.js
export const dynamic     = "force-dynamic";
export const maxDuration = 60;

import { gunzipSync }                                  from "zlib";
import { BSON, ObjectId }                              from "mongodb";
import { withTransaction }                             from "@/lib/mongodb";
import { ok, handleError, requireAuth, HttpError, refreshSite } from "@/lib/apiHelpers";
import { CARD_TYPES }                                  from "@/lib/cardSchema";

const COLLECTIONS = ["plans", "phases", "cards"];
const MAX_BYTES   = 100 * 1024 * 1024;

const bad = (message) => { throw new HttpError(message, 400); };

/** Read the backup and check all of it before anything is deleted. */
function readBackup(buffer) {
  let backup;
  try {
    backup = BSON.EJSON.parse(gunzipSync(buffer, { maxOutputLength: MAX_BYTES }).toString("utf8"));
  } catch {
    bad("This file could not be read as a DayDeck backup");
  }

  if (backup?.app !== "daydeck" || backup.version !== 1) bad("This is not a DayDeck backup file");

  for (const name of COLLECTIONS) {
    const docs = backup[name];
    if (!Array.isArray(docs) || docs.length !== backup.counts?.[name]) bad(`The backup is incomplete (${name})`);
    if (!docs.every(d => d?._id instanceof ObjectId)) bad(`The backup is damaged (${name} without a valid id)`);
    if (new Set(docs.map(d => String(d._id))).size !== docs.length) bad(`The backup is damaged (duplicate ${name})`);
  }

  if (!backup.plans.length) bad("This backup has no plans, so restoring it would erase everything");
  if (!backup.plans.every(p =>
    typeof p.slug === "string" && p.slug &&
    typeof p.title === "string" &&
    Object.values(CARD_TYPES).includes(p.cardType)
  )) bad("The backup is damaged (invalid plan)");
  if (new Set(backup.plans.map(p => p.slug)).size !== backup.plans.length) bad("The backup is damaged (duplicate plan slug)");
  if (![...backup.phases, ...backup.cards].every(d => typeof d.planSlug === "string")) {
    bad("The backup is damaged (a phase or card without a plan)");
  }
  return backup;
}

// POST /api/restore — replace ALL plans, phases and cards with a backup made by
// GET /api/export. Body: the backup file, gzipped (Vercel caps requests at 4.5 MB).
export async function POST(request) {
  const authError = await requireAuth(request);
  if (authError) return authError;

  try {
    const backup = readBackup(Buffer.from(await request.arrayBuffer()));

    // strict: never delete the current data unless a failure would bring it back
    await withTransaction(async (db, session) => {
      for (const name of COLLECTIONS) {
        await db.collection(name).deleteMany({}, { session });
        if (backup[name].length) await db.collection(name).insertMany(backup[name], { session });
      }
    }, { strict: true });

    refreshSite();
    return ok(backup.counts);
  } catch (e) {
    return handleError(e);
  }
}
