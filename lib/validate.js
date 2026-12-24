// lib/validate.js
// Validation for everything the admin panel can write.
//
// Updates only look at fields whose value actually CHANGED. Imported cards can
// hold structured data or miss "required" fields; comparing first means that
// content is never rejected, rewritten or wiped by an unrelated edit.

import { CARD_TYPES, CARD_FIELDS } from "./cardSchema.js";
import { HttpError }               from "./apiHelpers.js";

const SLUG_RE  = /^[a-z0-9-]+$/;
const COLOR_RE = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const SECTION_TYPES = ["text", "list", "code", "link"];

const bad      = (message) => { throw new HttpError(message, 400); };
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const isBlank  = (v) => v === undefined || v === null ||
  (typeof v === "string" && !v.trim()) || (Array.isArray(v) && v.length === 0);
const same     = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

function text(label, value) {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string" && typeof value !== "number") bad(`${label} must be text`);
  return String(value).trim();
}

function requiredText(label, value) {
  return text(label, value) || bad(`${label} is required`);
}

function number(label, value) {
  if (isBlank(value)) return "";
  const n = Number(value);
  if (typeof value === "object" || !Number.isFinite(n)) bad(`${label} must be a number`);
  return n;
}

function links(label, value, withBadge) {
  if (isBlank(value)) return [];
  if (!Array.isArray(value)) bad(`${label} must be a list`);
  return value
    .filter(isObject)
    .map(s => ({
      ...s,
      t: text(label, s.t),
      u: text(label, s.u),
      ...(withBadge && { b: text(label, s.b) || "docs" }),
    }))
    .filter(s => s.t || s.u);
}

function flexSections(label, value) {
  if (isBlank(value)) return [];
  if (!Array.isArray(value)) bad(`${label} must be a list`);
  return value
    .filter(isObject)
    .map(s => ({
      ...s,
      label:   text("Section label", s.label),
      type:    SECTION_TYPES.includes(s.type) ? s.type : "text",
      // Pasted JSON sometimes gives list items as an array
      content: Array.isArray(s.content) ? s.content.map(String).join("\n")
             : isObject(s.content)      ? bad("Section content must be text")
             : String(s.content ?? ""),
    }))
    .filter(s => s.label || s.content.trim());
}

function cardField(field, value) {
  const { key, label, type, options } = field;
  switch (type) {
    case "number":        return number(label, value);
    case "sources":       return links(label, value, true);
    case "flex-sections": return flexSections(label, value);
    case "tags": {
      if (isBlank(value)) return [];
      // Object items come from imported cards and are kept exactly as they are
      return (Array.isArray(value) ? value : [value])
        .map(v => (typeof v === "string" ? v.trim() : v))
        .filter(v => !isBlank(v));
    }
    case "select": {
      const v = text(label, value);
      if (v && !options.includes(v)) bad(`${label} must be one of: ${options.join(", ")}`);
      return v;
    }
    case "textarea":
      if (!isBlank(value) && typeof value !== "string") bad(`${label} must be text`);
      return value ?? ""; // keep indentation in code and snippets
    default: {
      const v = text(label, value);
      if (key === "color" && v && !COLOR_RE.test(v)) bad(`${label} must be a hex value, e.g. #06d6a0`);
      return v;
    }
  }
}

/* ── Cards ── */

/** Every field a card of this type may contain; anything else is ignored. */
function fieldsFor(cardType) {
  const fields = CARD_FIELDS[cardType] || [];
  return fields.some(f => f.key === "phase")
    ? fields
    : [...fields, { key: "phase", label: "Phase ID", type: "text", required: true }];
}

export function validateNewCard(cardType, body) {
  const fields  = fieldsFor(cardType);
  const missing = fields.filter(f => f.required && isBlank(body[f.key])).map(f => f.label);
  if (missing.length) bad(`Please fill in: ${missing.join(", ")}`);

  const card = {};
  for (const f of fields) {
    if (body[f.key] !== undefined) card[f.key] = cardField(f, body[f.key]);
  }
  return card;
}

export function validateCardChanges(existing, body) {
  const changes = {};
  for (const f of fieldsFor(existing.cardType)) {
    if (!(f.key in body) || same(body[f.key], existing[f.key])) continue;
    const value = cardField(f, body[f.key]);
    if (f.required && isBlank(value) && !isBlank(existing[f.key])) bad(`${f.label} is required`);
    changes[f.key] = value;
  }
  return changes;
}

/* ── Plans ── */

const planRules = {
  title:       (v) => requiredText("Title", v),
  fullTitle:   (v) => text("Full title", v),
  emoji:       (v) => text("Emoji", v),
  tabLabel:    (v) => text("Tab label", v),
  description: (v) => text("Description", v),
  eyebrow:     (v) => text("Eyebrow", v),
  slug: (v) => {
    const s = requiredText("Slug", v);
    if (!SLUG_RE.test(s)) bad("Slug must be lowercase letters, numbers, and hyphens only (e.g. my-plan)");
    return s;
  },
  color: (v) => {
    const s = text("Color", v);
    if (s && !/^#[0-9a-f]{6}$/i.test(s)) bad("Color must be a valid 6-digit hex value (e.g. #60A5FA)");
    return s;
  },
};

export function validateNewPlan(body) {
  if (!Object.values(CARD_TYPES).includes(body.cardType)) {
    bad(`Card type must be one of: ${Object.values(CARD_TYPES).join(", ")}`);
  }
  const plan = { cardType: body.cardType };
  for (const [key, rule] of Object.entries(planRules)) plan[key] = rule(body[key]);
  return plan;
}

export function validatePlanChanges(existing, body) {
  if ("cardType" in body && body.cardType !== existing.cardType) {
    bad("The card type of an existing plan cannot be changed");
  }
  return pickChanges(existing, body, planRules);
}

/* ── Phases ── */

const phaseRules = {
  label:     (v) => requiredText("Label", v),
  title:     (v) => text("Title", v),
  meta:      (v) => text("Meta", v),
  weekGoal:  (v) => text("Week goal", v),
  resources: (v) => links("Related resources", v, false),
};

export function validateNewPhase(body) {
  const phase = { phaseId: requiredText("Phase ID", body.phaseId) };
  for (const [key, rule] of Object.entries(phaseRules)) phase[key] = rule(body[key]);
  return phase;
}

export function validatePhaseChanges(existing, body) {
  if ("phaseId" in body && body.phaseId !== existing.phaseId) {
    bad("The ID of an existing phase cannot be changed");
  }
  return pickChanges(existing, body, phaseRules);
}

function pickChanges(existing, body, rules) {
  const all = { ...rules, order: (v) => (typeof v === "number" && Number.isFinite(v) ? v : bad("Order must be a number")) };
  const changes = {};
  for (const [key, rule] of Object.entries(all)) {
    if (key in body && !same(body[key], existing[key])) changes[key] = rule(body[key]);
  }
  return changes;
}
