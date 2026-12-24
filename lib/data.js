// lib/data.js
// Server-side data fetchers used by Server Components and GET /api/plans.
// cache() shares one result between everything that asks during the same request
// (layout, page and metadata), so the same query never runs twice.

import { cache } from "react";
import { getDb } from "./mongodb.js";
import { cardTitle, cardBadge, cardBody } from "./cardText.js";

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

/** Card ids per plan slug — lets the home page show progress for each plan */
export async function getCardIds() {
  const db   = await getDb();
  const rows = await db
    .collection("cards")
    .aggregate([{ $group: { _id: "$planSlug", ids: { $push: { $toString: "$_id" } } } }])
    .toArray();
  return Object.fromEntries(rows.map(r => [r._id, r.ids]));
}

/** Everything the search box needs. Short keys, because this lists every card. */
export async function getSearchIndex() {
  const db = await getDb();
  const [plans, phases, cards] = await Promise.all([
    getPlans(),
    db.collection("phases").find({}).toArray(),
    db.collection("cards").find({}).sort({ order: 1 }).toArray(),
  ]);
  const phaseLabel = new Map(phases.map(p => [`${p.planSlug}/${p.phaseId}`, p.label]));

  return {
    plans: Object.fromEntries(plans.map(p => [p.slug, { title: p.title, emoji: p.emoji || "" }])),
    cards: plans.flatMap(plan =>
      cards.filter(c => c.planSlug === plan.slug).map(c => ({
        i: String(c._id),
        p: plan.slug,
        h: phaseLabel.get(`${plan.slug}/${c.phase}`) || "",
        t: cardTitle(c, plan.cardType),
        b: cardBadge(c),
        x: cardBody(c),
      }))
    ),
  };
}
