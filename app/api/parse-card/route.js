// app/api/parse-card/route.js
// Smart Paste → "Paste Text": Gemini reads the notes and returns the fields of one card.

export const dynamic     = "force-dynamic";
export const maxDuration = 60;

import { ok, fail, handleError, parseBody, requireAuth, HttpError } from "@/lib/apiHelpers";
import { CARD_TYPES } from "@/lib/cardSchema";
import { buildPrompt, buildSchema, readCard } from "@/lib/smartCard";

// Set GEMINI_MODEL to switch models without a code change
const MODEL    = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const API_URL  = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;
const MAX_TEXT = 50_000;

async function askGemini(prompt, schema) {
  const res = await fetch(API_URL, {
    method: "POST",
    // The key goes in a header: URLs end up in logs, headers normally don't
    headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0, responseMimeType: "application/json", ...(schema && { responseSchema: schema }) },
    }),
    signal: AbortSignal.timeout(50_000),
  }).catch(e => {
    throw new HttpError(e.name === "TimeoutError" ? "Gemini took too long — try a shorter text" : "Could not reach Gemini — try again", 502);
  });

  const data = await res.json().catch(() => ({}));
  if (res.ok) return data;

  // Some models are stricter about the format; the prompt alone also describes it
  if (res.status === 400 && schema) return askGemini(prompt, null);

  console.error("[parse-card] Gemini error:", res.status, data?.error?.message);
  if (res.status === 404) throw new HttpError(`The Gemini model "${MODEL}" is not available for your key. Set GEMINI_MODEL in Vercel to a newer model.`, 502);
  if (res.status === 429) throw new HttpError("The Gemini limit has been reached — wait a little and try again", 429);
  throw new HttpError(data?.error?.message || `Gemini error (${res.status})`, 502);
}

export async function POST(request) {
  const authError = await requireAuth(request);
  if (authError) return authError;

  try {
    const body     = await parseBody(request);
    const text     = typeof body?.text === "string" ? body.text.trim() : "";
    const cardType = body?.cardType || CARD_TYPES.FLEX;

    if (!text)                                         return fail("Paste some text first");
    if (text.length > MAX_TEXT)                        return fail("That is too much text for one card. Use ↑ Import for a whole document.");
    if (!Object.values(CARD_TYPES).includes(cardType)) return fail("Unknown card type");
    if (!process.env.GEMINI_API_KEY) return fail("GEMINI_API_KEY is not set. Add it in Vercel → Settings → Environment Variables, then redeploy.", 500);

    const data   = await askGemini(buildPrompt(cardType, text), buildSchema(cardType));
    const answer = (data.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || "").join("");

    let raw;
    try {
      raw = JSON.parse(answer.replace(/^\s*```(?:json)?\s*/i, "").replace(/```\s*$/, ""));
    } catch {
      console.error("[parse-card] not JSON:", answer.slice(0, 500));
      return fail("Gemini's answer could not be read. Try again, or paste more structured text.", 502);
    }

    const card = readCard(cardType, Array.isArray(raw) ? raw[0] : raw);
    if (!Object.keys(card).length) return fail("No card content was found in that text", 422);
    return ok(card);
  } catch (e) {
    return handleError(e);
  }
}
