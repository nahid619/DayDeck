// app/admin/dashboard/page.js
export const dynamic = "force-dynamic";

import { getServerSession } from "next-auth";
import { redirect }         from "next/navigation";
import { authOptions }      from "@/lib/authOptions";
import { getPlans }         from "@/lib/data";
import { getDb }            from "@/lib/mongodb";
import { createIndexes }    from "@/lib/indexes";
import AdminShell           from "@/components/admin/AdminShell";

export const metadata = { title: "Dashboard — DayDeck Admin" };

// Once per server instance. All content is added from this page, so a new
// database gets its indexes before it gets any plans.
async function ensureIndexes() {
  if (global._indexesReady) return;
  try {
    await createIndexes(await getDb());
    global._indexesReady = true;
  } catch (e) {
    console.error("[indexes] could not be created:", e.message); // slower, not broken
  }
}

export default async function DashboardPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/admin");

  await ensureIndexes();
  const plans = await getPlans();
  return <AdminShell initialPlans={JSON.parse(JSON.stringify(plans))} />;
}
