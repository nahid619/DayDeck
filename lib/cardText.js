// lib/cardText.js
// One place that turns any card, whatever its type, into a title and searchable text.

import { CARD_TYPES } from "./cardSchema.js";

// Bookkeeping, styling and link targets — not something anyone searches for
const SKIP = new Set([
  "_id", "planSlug", "planId", "cardType", "phase", "order", "createdAt", "updatedAt",
  "color", "icon", "filter", "part", "section", "entryId", "modNum", "cssNa",
  "u", "b", "id", "type", "topic", "title", "day", "storyId", "badge",
]);

const str = (v) => (typeof v === "string" || typeof v === "number" ? String(v).trim() : "");

export function cardTitle(card, cardType = card.cardType) {
  if (cardType === CARD_TYPES.DAY_PLAN) return `Day ${card.day || card.order} — ${str(card.topic)}`;
  return str(card.title) || str(card.topic) || "Untitled";
}

/** Short tag shown next to the title: story number, flex badge, module */
export function cardBadge(card) {
  return str(card.storyId) ? `#${card.storyId}` : str(card.badge) || str(card.modTitle);
}

function collect(value, out) {
  if (value === null || value === undefined || typeof value === "boolean") return;
  if (Array.isArray(value)) value.forEach(v => collect(v, out));
  else if (typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      // Inside a list item or section, "title"/"topic" are real content
      if (!SKIP.has(k) || k === "title" || k === "topic") collect(v, out);
    }
  }
  else if (str(value)) out.push(str(value));
}

/** Everything written on the card except its title */
export function cardBody(card) {
  const out = [];
  for (const [k, v] of Object.entries(card)) if (!SKIP.has(k)) collect(v, out);
  return out.join(" · ");
}

export const searchWords = (query) => query.toLowerCase().split(/\s+/).filter(Boolean);
export const matchesAll  = (text, words) => words.every(w => text.includes(w));
