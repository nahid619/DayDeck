// lib/data.js
// Server-side data fetchers used by Server Components and GET /api/plans.
// cache() shares one result between everything that asks during the same request
// (layout, page and metadata), so the same query never runs twice.

import { cache } from "react";
import { getDb } from "./mongodb.js";

// ── Plans ─────────────────────────────────────────────────────────────

/** Number of documents per planSlug, counted from the real documents */
async function countByPlan(db, collection) {
  const rows = await db
    .collection(collection)
    .aggregate([{ $group: { _id: "$planSlug", n: { $sum: 1 } } }])
    .toArray();
  return new Map(rows.map(r => [r._id, r.n]));
}

/** Get all plans ordered by their display order, with live card and phase counts */
export const getPlans = cache(async () => {
  const db = await getDb();
  const [plans, cards, phases] = await Promise.all([
    db.collection("plans").find({}).sort({ order: 1 }).toArray(),
    countByPlan(db, "cards"),
    countByPlan(db, "phases"),
  ]);
  return plans.map(plan => ({
    ...plan,
    totalCards:  cards.get(plan.slug)  || 0,
    totalPhases: phases.get(plan.slug) || 0,
  }));
});

/** Get a single plan by slug */
export const getPlanBySlug = cache(async (slug) => {
  const db = await getDb();
  return db.collection("plans").findOne({ slug });
});

// ── Phases ────────────────────────────────────────────────────────────

/** Get all phases for a plan, ordered */
export async function getPhasesByPlan(planSlug) {
  const db = await getDb();
  return db
    .collection("phases")
    .find({ planSlug })
    .sort({ order: 1 })
    .toArray();
}

// ── Cards ─────────────────────────────────────────────────────────────

/** Get all cards for a plan, optionally filtered by phase */
export async function getCardsByPlan(planSlug, phase = null) {
  const db    = await getDb();
  const query = { planSlug };
  if (phase) query.phase = phase;
  return db.collection("cards").find(query).sort({ order: 1 }).toArray();
}
