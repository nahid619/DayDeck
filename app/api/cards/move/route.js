// app/api/cards/move/route.js
export const dynamic = "force-dynamic";

import { withTransaction }                                     from "@/lib/mongodb";
import { ok, fail, handleError, parseBody, requireAuth,
         toObjectId, HttpError, refreshSite }                  from "@/lib/apiHelpers";

// POST /api/cards/move  { id, phase, after }
// Put a card right after the card `after`, or first in the phase when it is null.
// Used for dragging as well as for "Move to…" another phase.
export async function POST(request) {
  const authError = await requireAuth(request);
  if (authError) return authError;

  try {
    const body = await parseBody(request);
    const oid  = toObjectId(body?.id);
    if (!oid || typeof body.phase !== "string") return fail("Invalid move");

    const moved = await withTransaction(async (db, session) => {
      const card = await db.collection("cards").findOne({ _id: oid }, { session });
      if (!card) throw new HttpError("Card not found", 404);

      const phases = await db.collection("phases").find({ planSlug: card.planSlug }, { session }).toArray();
      const target = phases.find(p => p.phaseId === body.phase);
      if (!target) throw new HttpError(`There is no phase with the ID "${body.phase}" in this plan`, 400);

      const cards = await db.collection("cards")
        .find({ planSlug: card.planSlug }, { session, projection: { order: 1, phase: 1 } })
        .sort({ order: 1, _id: 1 })
        .toArray();
      const list = cards.filter(c => !c._id.equals(oid));

      let at;
      if (body.after) {
        at = list.findIndex(c => String(c._id) === body.after && c.phase === body.phase) + 1;
        if (!at) throw new HttpError("The list has changed — reload and try again", 409);
      } else {
        at = list.findIndex(c => c.phase === body.phase);
        if (at < 0) at = list.length;
      }
      list.splice(at, 0, card);

      // Fields that repeat the phase follow the card, if they matched before
      const from    = phases.find(p => p.phaseId === card.phase);
      const changes = { updatedAt: new Date() };
      if (card.phase !== target.phaseId) {
        changes.phase = target.phaseId;
        if (from && card.weekLabel === from.label)               changes.weekLabel = target.label;
        for (const key of ["part", "filter"]) if (card[key] && card[key] === card.phase) changes[key] = target.phaseId;
      }

      const writes = list.flatMap((c, i) => {
        const own = c === card;
        const set = { ...(c.order !== i + 1 && { order: i + 1 }), ...(own && changes) };
        return Object.keys(set).length ? [{ updateOne: { filter: { _id: c._id }, update: { $set: set } } }] : [];
      });
      await db.collection("cards").bulkWrite(writes, { session });
      return target.label;
    });

    refreshSite();
    return ok({ phase: moved });
  } catch (e) {
    return handleError(e);
  }
}
