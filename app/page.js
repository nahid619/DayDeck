// app/page.js
// Cached; every admin write refreshes it (see refreshSite in lib/apiHelpers.js)
export const revalidate = 300;

import { getPlans, getCardIds } from "@/lib/data";
import { redirect } from "next/navigation";
import HomeView     from "./HomeView";

export default async function RootPage() {
  const [plans, cardIds] = await Promise.all([getPlans(), getCardIds()]);
  if (!plans.length) redirect("/admin");
  return <HomeView plans={JSON.parse(JSON.stringify(plans))} cardIds={cardIds} />;
}