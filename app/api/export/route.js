// app/api/export/route.js
export const dynamic = "force-dynamic";

import { BSON }              from "mongodb";
import { getDb }             from "@/lib/mongodb";
import { handleError, requireAuth } from "@/lib/apiHelpers";

// GET /api/export — full backup of plans, phases and cards as one JSON file.
// Uses MongoDB Extended JSON ({ "$oid": … }, { "$date": … }) so ids and dates
// keep their real types and the backup can be restored exactly.
export async function GET(request) {
  const authError = await requireAuth(request);
  if (authError) return authError;

  try {
    const db = await getDb();
    const [plans, phases, cards] = await Promise.all(
      ["plans", "phases", "cards"].map(name =>
        db.collection(name).find({}).sort({ order: 1 }).toArray()
      )
    );

    const json = BSON.EJSON.stringify({
      app:        "daydeck",
      version:    1,
      exportedAt: new Date().toISOString(),
      counts:     { plans: plans.length, phases: phases.length, cards: cards.length },
      plans, phases, cards,
    }, null, 2);

    // Stream it: Vercel caps ordinary function responses at 4.5 MB
    return new Response(new Blob([json]).stream(), {
      headers: {
        "Content-Type":  "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    return handleError(e);
  }
}
