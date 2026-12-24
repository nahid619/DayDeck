// app/api/phases/[id]/route.js
export const dynamic = "force-dynamic";

import { getDb, withTransaction }                       from "@/lib/mongodb";
import { ok, fail, notFound, toObjectId, parseBody,
         requireAuth, handleError, HttpError }          from "@/lib/apiHelpers";
import { validatePhaseChanges }                         from "@/lib/validate";

// GET /api/phases/[id]
export async function GET(request, { params }) {
  const authError = await requireAuth(request);
  if (authError) return authError;

  try {
    const { id } = await params;
    const oid    = toObjectId(id);
    if (!oid) return fail("Invalid id");

    const db    = await getDb();
    const phase = await db.collection("phases").findOne({ _id: oid });
    if (!phase) return notFound("Phase");
    return ok(phase);
  } catch (e) {
    return handleError(e);
  }
}

// PUT /api/phases/[id]
export async function PUT(request, { params }) {
  const authError = await requireAuth(request);
  if (authError) return authError;

  try {
    const { id } = await params;
    const oid    = toObjectId(id);
    if (!oid) return fail("Invalid id");

    const body = await parseBody(request);
    if (!body) return fail("Invalid JSON body");

    const db       = await getDb();
    const existing = await db.collection("phases").findOne({ _id: oid });
    if (!existing) return notFound("Phase");

    const changes = validatePhaseChanges(existing, body);
    const result = await db.collection("phases").findOneAndUpdate(
      { _id: oid },
      { $set: { ...changes, updatedAt: new Date() } },
      { returnDocument: "after" }
    );

    if (!result) return notFound("Phase");
    return ok(result);
  } catch (e) {
    return handleError(e);
  }
}

// DELETE /api/phases/[id] — also deletes all cards in this phase
export async function DELETE(request, { params }) {
  const authError = await requireAuth(request);
  if (authError) return authError;

  try {
    const { id } = await params;
    const oid    = toObjectId(id);
    if (!oid) return fail("Invalid id");

    // All-or-nothing, so a failure never leaves cards without a phase
    const cardsDeleted = await withTransaction(async (db, session) => {
      const phase = await db.collection("phases").findOne({ _id: oid }, { session });
      if (!phase) throw new HttpError("Phase not found", 404);

      const { deletedCount } = await db
        .collection("cards")
        .deleteMany({ planSlug: phase.planSlug, phase: phase.phaseId }, { session });

      await db.collection("phases").deleteOne({ _id: oid }, { session });

      await db.collection("plans").updateOne(
        { slug: phase.planSlug },
        { $inc: { totalPhases: -1, totalCards: -deletedCount } },
        { session }
      );
      return deletedCount;
    });

    return ok({ deleted: true, cardsDeleted });
  } catch (e) {
    return handleError(e);
  }
}