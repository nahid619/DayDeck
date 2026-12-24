import { test } from "node:test";
import assert   from "node:assert/strict";
import { validateNewCard, validateCardChanges, validateNewPlan, validatePlanChanges,
         validateNewPhase, validatePhaseChanges } from "../lib/validate.js";

const refuses = (fn, pattern) => assert.throws(fn, e => e.status === 400 && pattern.test(e.message));

test("empty cards are refused, naming what is missing", () => {
  refuses(() => validateNewCard("flex", { phase: "p1" }), /Title/);
  refuses(() => validateNewCard("day-plan", { phase: "p1" }), /Day #.*Topic.*Effort.*Week Label/);
});

test("unknown fields never reach the database", () => {
  const card = validateNewCard("flex", { phase: "p1", title: " T ", order: 9, _id: "x", planSlug: "other", evil: 1 });
  assert.deepEqual(card, { title: "T", phase: "p1" });
});

test("editing one field leaves imported data alone", () => {
  const imported = {
    cardType: "reference", phase: "m1", topic: "Buttons", difficulty: "⭐⭐", color: "var(--x)",
    core: [{ title: "Hit ratio", definition: "hits / total" }], sec: { definition: "D" },
  };
  assert.deepEqual(validateCardChanges(imported, { ...imported, notes: "new" }), { notes: "new" });
  assert.deepEqual(validateCardChanges(imported, imported), {});
});

test("a required field cannot be blanked, and options are checked", () => {
  const card = { cardType: "day-plan", phase: "w1", topic: "T", day: 1, effort: "light", weekLabel: "Week 1" };
  refuses(() => validateCardChanges(card, { topic: " " }), /Topic is required/);
  refuses(() => validateCardChanges(card, { effort: "huge" }), /light, normal, heavy/);
  assert.deepEqual(validateCardChanges(card, { day: 0 }), { day: 0 }, "0 is a value, not empty");
});

test("indentation in code is kept", () => {
  assert.equal(validateNewCard("reference", { phase: "p", title: "T", sldsCode: "  <p>\n\t x" }).sldsCode, "  <p>\n\t x");
});

test("plans: slug, type and color rules", () => {
  refuses(() => validateNewPlan({ slug: "My Plan", title: "T", cardType: "flex" }), /Slug/);
  refuses(() => validateNewPlan({ slug: "ok", title: "T", cardType: "nope" }), /Card type/);
  refuses(() => validatePlanChanges({ cardType: "flex" }, { cardType: "stories" }), /cannot be changed/);
  assert.deepEqual(validatePlanChanges({ cardType: "flex", title: "A", order: 1 }, { title: "B", order: 1, totalCards: 5 }), { title: "B" });
});

test("phases: the id cards point at cannot change", () => {
  assert.equal(validateNewPhase({ phaseId: " w1 ", label: "Week 1" }).phaseId, "w1");
  refuses(() => validatePhaseChanges({ phaseId: "w1", label: "Week 1" }, { phaseId: "w2" }), /cannot be changed/);
});
