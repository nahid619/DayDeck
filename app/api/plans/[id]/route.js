// app/api/plans/[id]/route.js
export const dynamic = "force-dynamic";

import { getDb, withTransaction }                       from "@/lib/mongodb";
import { ok, fail, notFound, toObjectId, parseBody,
         requireAuth, handleError, HttpError, refreshSite } from "@/lib/apiHelpers";
import { validatePlanChanges }                          from "@/lib/validate";

// Counts are worked out live in lib/data.js. Older plans still have stored ones,
// which may be wrong, so never send those out.
function withoutOldCounts({ totalCards, totalPhases, ...plan }) {
  return plan;
}

// GET /api/plans/[id]
export async function GET(request, { params }) {
  const authError = await requireAuth(request);
  if (authError) return authError;

  try {
    const { id } = await params;

    // Validate BEFORE building the query so we never pass { _id: null } to MongoDB
    const isHex24 = id.length === 24 && /^[0-9a-f]{24}$/i.test(id);
    const oid     = isHex24 ? toObjectId(id) : null;
    if (isHex24 && !oid) return fail("Invalid id");

    const query = oid ? { _id: oid } : { slug: id };
    const db    = await getDb();
    const plan  = await db.collection("plans").findOne(query);
    if (!plan) return notFound("Plan");
    return ok(withoutOldCounts(plan));
  } catch (e) {
    return handleError(e);
  }
}

// PUT /api/plans/[id] — update plan metadata
export async function PUT(request, { params }) {
  const authError = await requireAuth(request);
  if (authError) return authError;

  try {
    const { id }  = await params;
    const oid     = toObjectId(id);
    if (!oid) return fail("Invalid id");

    const body = await parseBody(request);
    if (!body) return fail("Invalid JSON body");

    // All-or-nothing: a slug change also has to reach every phase and card
    const updated = await withTransaction(async (db, session) => {
      const existing = await db.collection("plans").findOne({ _id: oid }, { session });
      if (!existing) throw new HttpError("Plan not found", 404);

      const changes = validatePlanChanges(existing, body);

      if (changes.slug) {
        const conflict = await db.collection("plans").findOne({ slug: changes.slug, _id: { $ne: oid } }, { session });
        if (conflict) throw new HttpError(`Slug "${changes.slug}" is already taken`, 409);

        for (const name of ["phases", "cards"]) {
          await db.collection(name).updateMany(
            { planSlug: existing.slug },
            { $set: { planSlug: changes.slug } },
            { session }
          );
        }
      }

      return db.collection("plans").findOneAndUpdate(
        { _id: oid },
        { $set: { ...changes, updatedAt: new Date() } },
        { returnDocument: "after", session }
      );
    });

    refreshSite();
    return ok(withoutOldCounts(updated));
  } catch (e) {
    return handleError(e);
  }
}

// DELETE /api/plans/[id] — delete plan + its phases and cards
export async function DELETE(request, { params }) {
  const authError = await requireAuth(request);
  if (authError) return authError;

  try {
    const { id } = await params;
    const oid    = toObjectId(id);
    if (!oid) return fail("Invalid id");

    // All-or-nothing, so a failure never leaves phases or cards without a plan
    const slug = await withTransaction(async (db, session) => {
      const plan = await db.collection("plans").findOne({ _id: oid }, { session });
      if (!plan) throw new HttpError("Plan not found", 404);

      await db.collection("phases").deleteMany({ planSlug: plan.slug }, { session });
      await db.collection("cards").deleteMany({ planSlug: plan.slug }, { session });
      await db.collection("plans").deleteOne({ _id: oid }, { session });
      return plan.slug;
    });

    refreshSite();
    return ok({ deleted: true, slug });
  } catch (e) {
    return handleError(e);
  }
}
