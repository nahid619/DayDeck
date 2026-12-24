// lib/indexes.js
// The indexes DayDeck needs — used by the app itself and by scripts/migrate.js.
// Creating an index that already exists does nothing, so this is safe to repeat.

const INDEXES = {
  plans: [
    [{ slug: 1 }, { unique: true }],
    [{ order: 1 }],
  ],
  phases: [
    [{ planSlug: 1, order: 1 }],
    [{ planSlug: 1, phaseId: 1 }],
  ],
  cards: [
    [{ planSlug: 1, order: 1 }],
    [{ planSlug: 1, phase: 1 }],
  ],
};

export async function createIndexes(db) {
  const jobs = Object.entries(INDEXES).flatMap(([name, list]) =>
    list.map(([keys, options]) => db.collection(name).createIndex(keys, options))
  );
  const results = await Promise.allSettled(jobs);
  const failed  = results.filter(r => r.status === "rejected").map(r => r.reason);
  if (failed.length) throw failed[0];
}
