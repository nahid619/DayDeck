// lib/planImport.js
// Compares a parsed document (lib/parseDocument.js) with what a plan already has,
// and works out the result for every card. Nothing is saved here.
//
//   new      → not in the plan yet
//   partial  → in the plan, but some of the document's content is missing
//   complete → the plan already has everything the document says
//
// Text the admin wrote, corrected links and extra sections are always kept.

import { autoPhaseId } from "./phaseId.js";

/* ── Comparing text by its words, ignoring formatting and list numbers ── */

const words = (text) =>
  (text || "")
    .replace(/\]\([^)]*\)/g, "]")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/^\s*\d+[.)]\s/gm, "")
    .replace(/\(\d\)/g, "")
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu) || [];

const key = (text) => words(text).join(" ");

/** Words of `text` that are not found in `other` */
function missingWords(text, other) {
  const have = new Map();
  for (const w of words(other)) have.set(w, (have.get(w) || 0) + 1);
  return words(text).filter(w => {
    const n = have.get(w) || 0;
    if (n) have.set(w, n - 1);
    return !n;
  });
}

function coverage(text, other) {
  const total = words(text).length;
  return total ? 1 - missingWords(text, other).length / total : 1;
}

/** A stray word or a fixed typo is not missing content */
const contains = (text, other) => {
  const missing = missingWords(text, other).length;
  return missing === 0 || (missing <= 2 && coverage(text, other) >= 0.95);
};

const linkRows = (content) =>
  (content || "").split("\n").map(l => l.trim()).filter(Boolean).map(line => {
    const i = line.lastIndexOf(" | ");
    return i < 0 ? { label: line, url: line, line } : { label: line.slice(0, i), url: line.slice(i + 3).trim(), line };
  });

const sameLink = (a, b) => a.url === b.url || (key(a.label) && key(a.label) === key(b.label)) ||
  (words(a.label).length > 2 && coverage(a.label, b.label) >= 0.8);

const allText = (sections) => sections.map(s => `${s.label}\n${s.content}`).join("\n");

/* ── One card ── */

/** Add only what the existing card lacks */
function completeCard(doc, existing) {
  const sections = (existing.sections || []).map(s => ({ ...s, content: s.content || "" }));
  const before   = allText(sections);
  const changes  = [];
  let position   = 0; // where the next missing section belongs

  for (const s of doc.sections) {
    const sameLabel = sections.findIndex(e => key(e.label) === key(s.label));

    if (s.type === "link") {
      const known   = sections.filter(e => e.type === "link").flatMap(e => linkRows(e.content));
      const missing = linkRows(s.content).filter(l => !known.some(k => sameLink(l, k)));
      let at = sameLabel >= 0 && sections[sameLabel].type === "link" ? sameLabel : sections.findIndex(e => e.type === "link");
      if (missing.length) {
        const rows = missing.map(l => l.line).join("\n");
        if (at >= 0) sections[at] = { ...sections[at], content: `${sections[at].content.trim()}\n${rows}` };
        else { at = position; sections.splice(at, 0, { ...s, content: rows }); }
        changes.push(`${missing.length} link${missing.length === 1 ? "" : "s"} added`);
      }
      if (at >= 0) position = at + 1;
      continue;
    }

    if (contains(s.content, before)) {
      if (sameLabel >= 0) position = sameLabel + 1;
      continue;
    }
    const pair = sameLabel >= 0 ? sameLabel : sections.findIndex(e => e.type !== "link" && coverage(e.content, s.content) >= 0.8 && words(e.content).length > 3);
    if (pair >= 0 && contains(sections[pair].content, s.content)) {
      // Everything already there is in the document's version, so nothing is lost
      sections[pair] = { ...s, label: sections[pair].label };
      position = pair + 1;
      changes.push(`“${s.label}” completed`);
    } else {
      sections.splice(pair >= 0 ? pair + 1 : position, 0, s);
      position = (pair >= 0 ? pair + 1 : position) + 1;
      changes.push(pair >= 0 ? `“${s.label}” added, your version kept` : `“${s.label}” added`);
    }
  }

  const badge = existing.badge || doc.badge;
  if (badge !== (existing.badge || "")) changes.push(`tag “${badge}” added`);
  return { card: { title: existing.title, badge, sections }, changes };
}

/** Use the document's text and formatting, but keep what only the admin added */
function replaceCard(doc, existing) {
  const own      = (existing.sections || []).map(s => ({ ...s, content: s.content || "" }));
  const ownLinks = own.filter(s => s.type === "link").flatMap(s => linkRows(s.content));
  const used     = new Set();

  const sections = doc.sections.map(s => s.type !== "link" ? s : {
    ...s,
    content: linkRows(s.content).map(l => {
      const mine = ownLinks.find(k => sameLink(l, k)); // may point to a corrected address
      if (mine) used.add(mine);
      return `${l.label} | ${mine ? mine.url : l.url}`;
    }).join("\n"),
  });

  const text = allText(doc.sections);
  for (const s of own) {
    if (s.type === "link") {
      const extra = linkRows(s.content).filter(l => !used.has(l) && ![...used].some(u => u.line === l.line));
      if (extra.length) sections.push({ ...s, content: extra.map(l => l.line).join("\n") });
    } else if (s.content.trim() && coverage(s.content, text) < 0.8) {
      sections.push(s);
    }
  }
  return { title: doc.title, badge: doc.badge || existing.badge || "", sections };
}

const signature = (c) => JSON.stringify([c.title, c.badge || "", (c.sections || []).map(s => [s.label, s.type, s.content])]);

/* ── The whole plan ── */

function newPhaseId(phase, taken) {
  const short = { Phase: "p", Section: "s", Part: "s", Week: "w", Module: "m", Chapter: "ch" }[phase.word];
  return autoPhaseId(short && phase.number ? `${short}${phase.number}` : phase.label, taken);
}

export function planImport(doc, { phases, cards }, { withExtras = false } = {}) {
  const docPhases = [
    ...doc.phases,
    ...(withExtras && doc.extras.length
      ? [{ word: "", number: "", label: "Guide", title: "About this guide", meta: "", goal: "", resources: [], cards: doc.extras }]
      : []),
  ];

  const usedCards  = new Set();
  const usedPhases = new Set();
  const taken      = phases.map(p => ({ phaseId: p.phaseId }));
  const findCard   = (c) =>
    cards.find(e => !usedCards.has(e._id) && c.badge && key(e.badge) === key(c.badge)) ||
    cards.find(e => !usedCards.has(e._id) && key(e.title) && key(e.title) === key(c.title) && (!e.badge || !c.badge));

  return docPhases.map((p, i) => {
    const items = p.cards.map((c, j) => {
      const existing = findCard(c);
      if (existing) usedCards.add(existing._id);
      const base = { key: `${i}-${j}`, badge: c.badge, title: c.title };
      if (!existing) return { ...base, status: "new", changes: [], add: c };
      const { card, changes } = completeCard(c, existing);
      const replacement = replaceCard(c, existing);
      return {
        ...base,
        id: existing._id,
        status: changes.length ? "partial" : "complete",
        changes,
        add: changes.length ? card : null,
        replace: signature(replacement) === signature(existing) ? null : replacement,
        existing,
        phaseId: existing.phase,
      };
    });

    // The existing phase is the one holding these cards, else one with this name
    const holds = {};
    for (const it of items) if (it.phaseId) holds[it.phaseId] = (holds[it.phaseId] || 0) + 1;
    const mostly = Object.entries(holds).sort((a, b) => b[1] - a[1])[0]?.[0];
    const free   = (e) => !usedPhases.has(e._id);
    const match  = phases.find(e => free(e) && e.phaseId === mostly) ||
      phases.find(e => free(e) && [e.label, e.title].some(t => key(t) && (key(t) === key(p.label) || key(t) === key(p.title))));

    const info = { label: p.label, title: p.title === p.label ? "" : p.title, meta: p.meta, weekGoal: p.goal, resources: p.resources };
    if (match) {
      usedPhases.add(match._id);
      // Fill in blanks only; never change what is already written
      const fill = Object.fromEntries(Object.entries(info).filter(([k, v]) => v?.length && !match[k]?.length));
      return { key: String(i), id: match._id, phaseId: match.phaseId, label: match.label, title: match.title || "", fill, cards: items };
    }
    const phaseId = newPhaseId(p, taken);
    taken.push({ phaseId });
    return { key: String(i), phaseId, label: p.label, title: info.title, create: { phaseId, ...info }, cards: items };
  });
}

/**
 * The request for POST /api/import.
 * mode: "complete" (add missing parts), "replace" (document version) or "skip",
 * for cards that already exist. `excluded` holds the keys of unticked cards.
 */
export function buildImport(planSlug, plan, { mode, excluded }) {
  const resultFor = (it) =>
    excluded.has(it.key) ? null :
    it.status === "new"  ? it.add :
    mode === "replace"   ? it.replace :
    mode === "complete"  ? it.add : null;

  return {
    planSlug,
    phases: plan
      .map(p => ({
        phaseId: p.phaseId,
        ...(p.create ? { create: p.create } : { id: p.id, fill: mode === "skip" ? {} : p.fill }),
        // Every card of the document in order, so new ones land in the right place
        cards: p.cards
          .map(it => ({ ...(it.id && { id: it.id }), ...(resultFor(it) && { card: resultFor(it) }) }))
          .filter(c => c.id || c.card),
      }))
      .filter(p => p.id || p.cards.length),
  };
}
