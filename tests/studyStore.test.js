import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

const KEY = "daydeck-study";
let data;
let fresh = 0;

beforeEach(() => {
  data = {};
  globalThis.window = { addEventListener() {}, removeEventListener() {} };
  globalThis.localStorage = {
    getItem: (k) => data[k] ?? null,
    setItem: (k, v) => { data[k] = String(v); },
  };
});

/** A new copy of the module, like opening the site in a new tab */
const openTab = () => import(`../lib/studyStore.js?tab=${fresh++}`);

test("progress and notes are saved and come back", async () => {
  const a = await openTab();
  a.toggle("done", "c1");
  a.setNote("c1", "remember");
  a.setLast("p1", "c1", "Day 1");
  const b = await openTab();
  assert.ok(b.getStudy().done.c1);
  assert.equal(b.getStudy().notes.c1, "remember");
  assert.equal(b.getStudy().last.p1.card, "c1");
  b.toggle("done", "c1");
  b.setNote("c1", "  ");
  assert.deepEqual([b.getStudy().done, b.getStudy().notes], [{}, {}]);
});

test("two open tabs do not undo each other", async () => {
  const a = await openTab(), b = await openTab();
  a.getStudy(); b.getStudy();
  a.toggle("done", "c1");
  b.toggle("star", "c2");
  const saved = JSON.parse(data[KEY]);
  assert.ok(saved.done.c1 && saved.star.c2);
});

test("damaged or blocked storage does not break the site", async () => {
  data[KEY] = "not json";
  const a = await openTab();
  a.markDone("c1");
  assert.ok(a.getStudy().done.c1);

  globalThis.localStorage = { getItem: () => null, setItem: () => { throw new Error("full"); } };
  const b = await openTab();
  b.markDone("c1");
  b.markDone("c2");
  assert.deepEqual(Object.keys(b.getStudy().done), ["c1", "c2"]);
});
