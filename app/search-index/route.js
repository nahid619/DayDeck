// app/search-index/route.js
// Text of every card, for the search box. Downloaded once, when search is first
// opened, and then searched in the browser. Cached and refreshed like the pages.
export const dynamic    = "force-static";
export const revalidate = 300;

import { NextResponse }   from "next/server";
import { getSearchIndex } from "@/lib/data";

export async function GET() {
  return NextResponse.json(await getSearchIndex());
}
