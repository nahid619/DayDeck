// app/api/plans/route.js
export const dynamic = "force-dynamic";

import { getDb }                               from "@/lib/mongodb";
import { ok, fail, handleError, parseBody, requireAuth } from "@/lib/apiHelpers";
import { validateNewPlan }                     from "@/lib/validate";

// GET /api/plans — return all plans sorted by order
// Counters (totalCards, totalPhases) are computed live from the DB
// so they can never drift, even if $inc operations are missed.
export async function GET(request) {
  const authError = await requireAuth(request);
  if (authError) return authError;

  try {
    const db    = await getDb();
    const plans = await db
      .collection("plans")
      .find({})
      .sort({ order: 1 })
      .toArray();

    // Compute accurate counts in parallel for all plans
    const plansWithCounts = await Promise.all(
      plans.map(async (plan) => {
        const [totalCards, totalPhases] = await Promise.all([
          db.collection("cards").countDocuments({ planSlug: plan.slug }),
          db.collection("phases").countDocuments({ planSlug: plan.slug }),
        ]);
        return { ...plan, totalCards, totalPhases };
      })
    );

    return ok(plansWithCounts);
  } catch (e) {
    return handleError(e);
  }
}

// POST /api/plans — create a new plan
export async function POST(request) {
  const authError = await requireAuth(request);
  if (authError) return authError;

  try {
    const body = await parseBody(request);
    if (!body) return fail("Invalid JSON body");

    const plan     = validateNewPlan(body);
    const { slug } = plan;

    const db = await getDb();

    // Prevent duplicate slugs
    const exists = await db.collection("plans").findOne({ slug });
    if (exists) return fail(`A plan with slug "${slug}" already exists`, 409);

    // Assign the next order value
    const last = await db
      .collection("plans")
      .find({})
      .sort({ order: -1 })
      .limit(1)
      .toArray();
    const order = last.length ? last[0].order + 1 : 1;

    const doc = {
      ...plan,
      fullTitle: plan.fullTitle || plan.title,
      emoji:     plan.emoji     || "📚",
      color:     plan.color     || "#60A5FA",
      tabLabel:  plan.tabLabel  || plan.title,
      heroStats:   [],
      totalCards:  0,
      totalPhases: 0,
      order,
      createdAt: new Date(),
    };

    const result = await db.collection("plans").insertOne(doc);
    return ok({ ...doc, _id: result.insertedId }, 201);
  } catch (e) {
    return handleError(e);
  }
}
