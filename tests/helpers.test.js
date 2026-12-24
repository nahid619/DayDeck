import { test } from "node:test";
import assert   from "node:assert/strict";
import { safeUrl }     from "../lib/safeUrl.js";
import { autoPhaseId } from "../lib/phaseId.js";
import { cardTitle, cardBadge, cardBody, searchWords, matchesAll } from "../lib/cardText.js";
import { CARD_TYPES, CARD_FIELDS, CARD_TYPE_LABELS } from "../lib/cardSchema.js";
import { readCard, exampleJson, buildPrompt, buildSchema } from "../lib/smartCard.js";
import { validateNewCard } from "../lib/validate.js";

test("links: https is added, unsafe ones are refused", () => {
  assert.equal(safeUrl("docs.python.org"), "https://docs.python.org/");
  assert.equal(safeUrl("/plan/python"), "/plan/python");
  for (const bad of ["javascript:alert(1)", " JAVASCRIPT:x", "java\nscript:alert(1)", "data:text/html,x", "#", "", null, "Read chapter 3"]) {
    assert.equal(safeUrl(bad), null, String(bad));
  }
});

test("phase ids are unique, also for labels without a-z", () => {
  assert.equal(autoPhaseId("Week 1", []), "week1");
  assert.equal(autoPhaseId("Week 1", [{ phaseId: "week1" }]), "week1-2");
  assert.equal(autoPhaseId("সপ্তাহ ১", []), "phase");
});

test("search finds text inside every kind of card", () => {
  const flex = { cardType: "flex", title: "Fib", badge: "Q5", sections: [{ label: "Steps", type: "text", content: "Perfect square" }] };
  assert.ok(matchesAll(`${cardBadge(flex)} ${cardTitle(flex)} ${cardBody(flex)}`.toLowerCase(), searchWords("Q5 square")));
  assert.match(cardBody({ core: [{ title: "Hit ratio" }], sec: { methods: ["GET"] }, color: "#fff", planSlug: "secret" }), /^Hit ratio · GET$/);
  assert.equal(cardTitle({ day: 3, topic: "Loops" }, "day-plan"), "Day 3 — Loops");
});

test("every card type has a label, fields, a prompt and a sample that works", () => {
  for (const type of Object.values(CARD_TYPES)) {
    assert.ok(CARD_TYPE_LABELS[type]);
    assert.ok(CARD_FIELDS[type].length);
    assert.ok(buildSchema(type).required.length);
    assert.match(buildPrompt(type, "my notes"), /<<<NOTES\nmy notes\nNOTES>>>/);
    const card = readCard(type, JSON.parse(exampleJson(type)));
    assert.doesNotThrow(() => validateNewCard(type, { ...card, phase: "p1", weekLabel: "Week 1" }), type);
  }
});

test("Smart Paste accepts loose input and ignores what does not belong", () => {
  assert.deepEqual(readCard("day-plan", {
    title: "Lists", day: "Day 5", effort: "HEAVY", topics: "- a\n- b", sources: ["[Docs](https://x.org)"], phase: "zz", evil: 1,
  }), { day: 5, topic: "Lists", effort: "heavy", topics: ["a", "b"], sources: [{ t: "Docs", u: "https://x.org", b: "docs" }] });
  assert.deepEqual(readCard("stories", { foo: 1 }), {});
  assert.deepEqual(readCard("flex", null), {});
});
