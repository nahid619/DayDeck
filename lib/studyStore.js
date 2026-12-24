// lib/studyStore.js
// A visitor's own progress, bookmarks and notes. Kept in this browser only
// (localStorage), so no login is needed. Cards are tracked by their database id,
// which survives edits, renames, moves and backup restores.

const KEY   = "daydeck-study";
const KINDS = ["done", "star", "review", "notes", "last"];

const EMPTY = Object.freeze({
  done:   {},  // cardId → time completed
  star:   {},  // cardId → time bookmarked
  review: {},  // cardId → time flagged
  notes:  {},  // cardId → text
  last:   {},  // planId → { card, label, at }
});

let state  = EMPTY;
let loaded = false;
let saved  = true; // false once the browser refuses to store; then keep to memory
const listeners = new Set();

function read() {
  try {
    const data = JSON.parse(localStorage.getItem(KEY)) || {};
    return Object.fromEntries(KINDS.map(k => [
      k, data[k] && typeof data[k] === "object" && !Array.isArray(data[k]) ? data[k] : {},
    ]));
  } catch {
    return EMPTY;
  }
}

function emit() { listeners.forEach(fn => fn()); }

function onStorage(e) {
  if (e.key !== KEY && e.key !== null) return; // null = everything was cleared
  state = read();
  emit();
}

export function subscribe(fn) {
  if (!listeners.size) window.addEventListener("storage", onStorage);
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
    if (!listeners.size) window.removeEventListener("storage", onStorage);
  };
}

export function getStudy() {
  if (!loaded) { state = read(); loaded = true; }
  return state;
}

export const getServerStudy = () => EMPTY;

function update(kind, change) {
  // Start from what is stored now, so two open tabs don't undo each other
  const current = saved ? read() : getStudy();
  const next    = { ...current, [kind]: { ...current[kind] } };
  change(next[kind]);
  state  = next;
  loaded = true;
  try { localStorage.setItem(KEY, JSON.stringify(next)); saved = true; }
  catch { saved = false; }
  emit();
}

/** kind: "done" | "star" | "review" */
export function toggle(kind, cardId) {
  update(kind, m => { if (m[cardId]) delete m[cardId]; else m[cardId] = Date.now(); });
}

export function markDone(cardId) {
  update("done", m => { m[cardId] ||= Date.now(); });
}

export function setNote(cardId, text) {
  update("notes", m => { if (text.trim()) m[cardId] = text; else delete m[cardId]; });
}

export function setLast(planId, card, label) {
  update("last", m => { m[planId] = { card, label, at: Date.now() }; });
}
