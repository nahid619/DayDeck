// lib/apiHelpers.js
// Tiny helpers so every route uses the same response shape.

import { NextResponse } from "next/server";
import { ObjectId }     from "mongodb";
import { getToken }     from "next-auth/jwt";
import { revalidatePath } from "next/cache";

export const ok    = (data, status = 200) =>
  NextResponse.json({ success: true,  data },    { status });

export const fail  = (message, status = 400) =>
  NextResponse.json({ success: false, error: message }, { status });

export const notFound = (what = "Document") =>
  fail(`${what} not found`, 404);

/** Throw anywhere inside a handler (even in a transaction) to answer with this status. */
export class HttpError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

/** Turn any thrown error into a response. */
export function handleError(e) {
  if (e instanceof HttpError) return fail(e.message, e.status);
  if (e.code === 11000)       return fail("That already exists — use a different slug or ID", 409);
  console.error("[api]", e);
  return fail(e.message, 500);
}

/**
 * Call after every successful write. Clears all cached public pages: the top nav
 * lists every plan and the card total, so any edit can affect every page.
 */
export function refreshSite() {
  revalidatePath("/", "layout");
}

/** Convert a string id to ObjectId, returning null if invalid */
export function toObjectId(id) {
  try { return new ObjectId(id); }
  catch { return null; }
}

/** Safely parse JSON body from a request */
export async function parseBody(request) {
  try {
    const body = await request.json();
    return body && typeof body === "object" && !Array.isArray(body) ? body : null;
  }
  catch { return null; }
}

/**
 * Check for a valid NextAuth JWT on the incoming request.
 * Returns a 401 NextResponse if not authenticated, or null if auth passed.
 *
 * Usage in any route handler:
 *   const authError = await requireAuth(request);
 *   if (authError) return authError;
 */
export async function requireAuth(request) {
  const token = await getToken({
    req:    request,
    secret: process.env.NEXTAUTH_SECRET,
  });
  if (!token) return fail("Unauthorized", 401);
  return null;
}