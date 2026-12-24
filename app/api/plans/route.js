// app/api/plans/route.js
export const dynamic = "force-dynamic";

import { getDb }                               from "@/lib/mongodb";
import { ok, fail, handleError, parseBody, requireAuth, refreshSite } from "@/lib/apiHelpers";
import { getPlans }                            from "@/lib/data";
import { validateNewPlan }                     from "@/lib/validate";

// GET /api/plans — all plans in display order, with live card and phase counts
export async function GET(request) {
  const authError = await requireAuth(request);
  if (authError) return authError;

  try {
    return ok(await getPlans());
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
      heroStats: [],
      order,
      createdAt: new Date(),
    };

    const result = await db.collection("plans").insertOne(doc);
    refreshSite();
    return ok({ ...doc, _id: result.insertedId }, 201);
  } catch (e) {
    return handleError(e);
  }
}
