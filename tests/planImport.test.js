import { test } from "node:test";
import assert   from "node:assert/strict";
import { parseDocument }           from "../lib/parseDocument.js";
import { planImport, buildImport } from "../lib/planImport.js";

const DOC = parseDocument(`## PHASE 1: Basics (Days 1–3)
> **Goal:** Learn the basics.
### Day 1 — One
- [ ] 📖 **Learn:** Everything about the first topic in detail.
- ✅ **Done when:** You finished the first exercise yourself.
- 📚 [Docs](https://old.example.com/docs)
### Day 2 — Two
- [ ] 📖 **Learn:** Second topic.
### Day 3 — Three
- [ ] 📖 **Learn:** Third topic.
`);

const phases = [{ _id: "ph1", phaseId: "start", label: "Phase 1", title: "Basics", meta: "", weekGoal: "", resources: [] }];
const mine = {
  _id: "c1", phase: "start", badge: "Day 1", title: "One",
  sections: [
    { label: "Learn", type: "text", content: "Everything about the first topic in detail." },
    { label: "Docs",  type: "link", content: "Docs | https://new.example.com/docs" },
    { label: "Video", type: "link", content: "My favourite video | https://example.com/video" },
  ],
};

test("adds only what is missing and keeps the admin's own content", () => {
  const [phase] = planImport(DOC, { phases, cards: [mine] });
  assert.deepEqual(phase.cards.map(c => c.status), ["partial", "new", "new"]);
  assert.equal(phase.id, "ph1");
  assert.deepEqual(phase.fill, { meta: "Days 1–3", weekGoal: "Learn the basics." });

  const { sections } = phase.cards[0].add;
  assert.deepEqual(sections.map(s => s.label), ["Learn", "Done when", "Docs", "Video"]);
  assert.match(sections[2].content, /new\.example\.com/, "a corrected link is not replaced by the old one");
});

test("importing the same document again changes nothing", () => {
  const first = planImport(DOC, { phases, cards: [mine] })[0];
  const saved = first.cards.map((c, i) => ({ _id: c.id || `n${i}`, phase: "start", ...c.add }));
  const again = planImport(DOC, { phases: [{ ...phases[0], ...first.fill }], cards: saved })[0];
  assert.deepEqual(again.cards.map(c => c.status), ["complete", "complete", "complete"]);
  assert.deepEqual(again.fill, {});
});

test("“document's version” still keeps extra sections and corrected links", () => {
  const { replace } = planImport(DOC, { phases, cards: [mine] })[0].cards[0];
  const all = JSON.stringify(replace.sections);
  assert.match(all, /My favourite video/);
  assert.match(all, /new\.example\.com/);
  assert.doesNotMatch(all, /old\.example\.com/);
});

test("the request leaves out unticked cards and never changes skipped ones", () => {
  const plan = planImport(DOC, { phases, cards: [mine] });
  const body = buildImport("plan", plan, { mode: "skip", excluded: new Set([plan[0].cards[1].key]) });
  assert.deepEqual(body.phases[0].cards.map(c => [c.id || "", c.card?.badge || ""]), [["c1", ""], ["", "Day 3"]]);
  assert.deepEqual(body.phases[0].fill, {});
});

test("new phases get ids that are free", () => {
  const [phase] = planImport(DOC, { phases: [{ _id: "x", phaseId: "p1", label: "Other", title: "" }], cards: [] });
  assert.notEqual(phase.phaseId, "p1");
});
