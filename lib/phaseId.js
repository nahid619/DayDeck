// lib/phaseId.js

/** Internal phase key from its label: "Week 1" → "week1", made unique in the plan. */
export function autoPhaseId(label, phases) {
  if (!label.trim()) return "";
  const taken = new Set((phases || []).map(p => p.phaseId));
  // Labels with no a-z/0-9 (e.g. Bangla) still need a usable key
  const base  = label.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 24) || "phase";
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  return id;
}
