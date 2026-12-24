import { test } from "node:test";
import assert   from "node:assert/strict";
import { parseDocument } from "../lib/parseDocument.js";

const ROADMAP = `# 🚀 My Roadmap

Read this first.

## PHASE 0: Getting Started (Days 1–2)

> **Goal:** Set things up.

📺 **Phase video:** [Crash course](https://example.com/v) (watch it once)

### Day 1 — What It Is
- [ ] 📖 **Learn:** A \`server\` answers requests.
- [ ] 🛠 **Do:** Build it:
  1. First step
  2. Second step
- ✅ **Done when:** You can explain it.
- 📚 [Docs](https://example.com/a) · [Guide](https://example.com/b)

### Day 2 — Next
- [ ] 📖 **Learn:** More.

---

## PHASE 1: Going Further (Days 3–4)

### Day 3 — Third
- [ ] 📖 **Learn:** Text.

### Day 5 — Fifth
- [ ] 📖 **Learn:** Text.

## The Rules

1. Practise daily
`;

test("finds phases and cards in a roadmap", () => {
  const doc = parseDocument(ROADMAP);
  assert.equal(doc.title, "My Roadmap");
  assert.deepEqual(doc.phases.map(p => [p.label, p.title, p.meta, p.cards.length]), [
    ["Phase 0", "Getting Started", "Days 1–2", 2],
    ["Phase 1", "Going Further", "Days 3–4", 2],
  ]);
  assert.match(doc.phases[0].goal, /^Set things up\./);
  assert.deepEqual(doc.phases[0].resources, [{ t: "Crash course", u: "https://example.com/v" }]);
});

test("splits a card into its sections with the right types", () => {
  const card = parseDocument(ROADMAP).phases[0].cards[0];
  assert.equal(card.badge, "Day 1");
  assert.equal(card.title, "What It Is");
  assert.deepEqual(card.sections, [
    { label: "Learn",     type: "text", content: "A `server` answers requests." },
    { label: "Do",        type: "text", content: "Build it:\n1. First step\n2. Second step" },
    { label: "Done when", type: "text", content: "You can explain it." },
    { label: "Resources", type: "link", content: "Docs | https://example.com/a\nGuide | https://example.com/b" },
  ]);
});

test("reports gaps in the numbering and keeps other chapters apart", () => {
  const doc = parseDocument(ROADMAP);
  assert.deepEqual(doc.warnings, ["Day 4 is missing from the document"]);
  assert.deepEqual(doc.extras.map(x => x.title), ["About this guide", "The Rules"]);
});

test("reads question lists: code, lists and remarks", () => {
  const doc = parseDocument(`## SECTION 1: Numbers
### Q1 — Even or Odd
**Problem:**
Is it even?

**Algorithm:**
1. Use \`%\`
2. Compare
> **Why?** Because.

**Example:**
\`\`\`
# not a heading
Input : 7
\`\`\`

### Q2 — Recursion
**Algorithm:**
- **Base case:** stop
- **Recursive case:**
  - call again
`);
  const [q1, q2] = doc.phases[0].cards;
  assert.equal(doc.phases[0].label, "Numbers");
  assert.deepEqual(q1.sections.map(s => [s.label, s.type]), [["Problem", "text"], ["Algorithm", "list"], ["Why?", "text"], ["Example", "code"]]);
  assert.equal(q1.sections[1].content, "Use `%`\nCompare");
  assert.equal(q1.sections[3].content, "# not a heading\nInput : 7");
  assert.equal(q2.sections.length, 1, "bold words inside a list are content, not new sections");
  assert.match(q2.sections[0].content, / {2}- call again/);
});

test("text without any headings gives no cards", () => {
  assert.deepEqual(parseDocument("just some words\nand more").phases, []);
  assert.deepEqual(parseDocument("").phases, []);
});
