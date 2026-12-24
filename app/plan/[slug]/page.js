// app/plan/[slug]/page.js
// Server component — fetches plan data, passes to client PlanView.
// TopNav is now in layout.js and persists across plan switches.
//
// The page is built on its first visit and then served from Vercel's cache.
// Every admin write calls refreshSite(), so edits show up straight away; the
// time limit below only matters for changes made outside the admin panel.
export const revalidate = 300;

import { notFound }                                       from "next/navigation";
import { getPlanBySlug, getPhasesByPlan, getCardsByPlan } from "@/lib/data";
import PlanView                                           from "@/components/plan/PlanView";

// No plans are built ahead of time, but having this makes the route cacheable
export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const plan = await getPlanBySlug(slug);
  return { title: plan ? `${plan.title} — DayDeck` : "DayDeck" };
}

export default async function PlanPage({ params }) {
  const { slug } = await params;

  const plan = await getPlanBySlug(slug);
  if (!plan) notFound();

  const [phases, cards] = await Promise.all([
    getPhasesByPlan(slug),
    getCardsByPlan(slug),
  ]);

  const serialise = (obj) => JSON.parse(JSON.stringify(obj));

  return (
    <PlanView
      plan={serialise(plan)}
      phases={serialise(phases)}
      cards={serialise(cards)}
    />
  );
}
