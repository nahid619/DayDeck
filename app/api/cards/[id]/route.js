// app/api/cards/[id]/route.js
export const dynamic = "force-dynamic";

import { getDb }                                        from "@/lib/mongodb";
import { ok, fail, notFound, toObjectId, parseBody,
         requireAuth, handleError }                     from "@/lib/apiHelpers";
import { validateCardChanges }                          from "@/lib/validate";

// GET /api/cards/[id]
export async function GET(request, { params }) {
  const authError = await requireAuth(request);
  if (authError) return authError;

  try {
    const { id } = await params;
    const oid    = toObjectId(id);
    if (!oid) return fail("Invalid id");

    const db   = await getDb();
    const card = await db.collection("cards").findOne({ _id: oid });
    if (!card) return notFound("Card");
    return ok(card);
  } catch (e) {
    return handleError(e);
  }
}

// PUT /api/cards/[id]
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
    const existing = await db.collection("cards").findOne({ _id: oid });
    if (!existing) return notFound("Card");

    const changes = validateCardChanges(existing, body);
    if (changes.phase) {
      const phase = await db.collection("phases").findOne({ planSlug: existing.planSlug, phaseId: changes.phase });
      if (!phase) return fail(`There is no phase with the ID "${changes.phase}" in this plan`);
    }

    const result = await db.collection("cards").findOneAndUpdate(
      { _id: oid },
      { $set: { ...changes, updatedAt: new Date() } },
      { returnDocument: "after" }
    );

    if (!result) return notFound("Card");
    return ok(result);
  } catch (e) {
    return handleError(e);
  }
}

// DELETE /api/cards/[id]
export async function DELETE(request, { params }) {
  const authError = await requireAuth(request);
  if (authError) return authError;

  try {
    const { id } = await params;
    const oid    = toObjectId(id);
    if (!oid) return fail("Invalid id");

    const db   = await getDb();
    const card = await db.collection("cards").findOne({ _id: oid });
    if (!card) return notFound("Card");

    await db.collection("cards").deleteOne({ _id: oid });

    // Decrement totalCards on the parent plan
    await db
      .collection("plans")
      .updateOne({ slug: card.planSlug }, { $inc: { totalCards: -1 } });

    return ok({ deleted: true });
  } catch (e) {
    return handleError(e);
  }
}