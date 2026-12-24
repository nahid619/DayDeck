// app/api/import/route.js
export const dynamic     = "force-dynamic";
export const maxDuration = 60;

import { ObjectId }                                from "mongodb";
import { withTransaction }                         from "@/lib/mongodb";
import { ok, fail, handleError, parseBody, requireAuth,
         toObjectId, HttpError, refreshSite }      from "@/lib/apiHelpers";
import { CARD_TYPES }                              from "@/lib/cardSchema";
import { validateNewCard, validateCardChanges,
         validateNewPhase, validatePhaseChanges }  from "@/lib/validate";

const MAX_CARDS = 1000;
const bad = (message) => { throw new HttpError(message, 400); };

/** Run a check and say which item it was about */
function about(name, check) {
  try { return check(); }
  catch (e) { throw e instanceof HttpError ? new HttpError(`${name}: ${e.message}`, e.status) : e; }
}

/**
 * Place new items among the existing ones, following the document: each goes
 * right after the item before it, or before the first one the plan already has.
 */
function arrange(existing, sequence) {
  const list = [...existing];
  let last = -1;
  sequence.forEach((id, i) => {
    let at = list.indexOf(id);
    if (at < 0) {
      if (last < 0) {
        const next = sequence.slice(i + 1).find(s => list.includes(s));
        at = next ? list.indexOf(next) : list.length;
      } else at = last + 1;
      list.splice(at, 0, id);
    }
    last = at;
  });
  return list;
}

// POST /api/import — add and update many phases and cards at once (see lib/planImport.js).
// All-or-nothing: if any card is refused, nothing at all is saved.
export async function POST(request) {
  const authError = await requireAuth(request);
  if (authError) return authError;

  try {
    const body = await parseBody(request);
    if (typeof body?.planSlug !== "string" || !Array.isArray(body.phases)) return fail("Invalid import");
    if (body.phases.reduce((n, p) => n + (p?.cards?.length || 0), 0) > MAX_CARDS) return fail(`An import can hold at most ${MAX_CARDS} cards`);

    const result = await withTransaction(async (db, session) => {
      const plan = await db.collection("plans").findOne({ slug: body.planSlug }, { session });
      if (!plan) throw new HttpError("Plan not found", 404);
      if (plan.cardType !== CARD_TYPES.FLEX) bad("Documents can only be imported into a Flex plan");

      const load   = (name) => db.collection(name).find({ planSlug: plan.slug }, { session }).sort({ order: 1 }).toArray();
      const phases = await load("phases");
      const cards  = await load("cards");
      const now    = new Date();
      const byId   = (list, id) => list.find(x => String(x._id) === id);
      const newPhases = [], newCards = [], phaseWrites = [], cardWrites = [];
      const phaseSequence = [], cardSequence = [];
      let updated = 0;

      for (const p of body.phases) {
        let phaseId;
        if (p.id) {
          const existing = byId(phases, p.id) || bad("A phase was changed since the preview — please import again");
          phaseId = existing.phaseId;
          const changes = about(existing.label, () => validatePhaseChanges(existing, p.fill || {}));
          if (Object.keys(changes).length) phaseWrites.push({ updateOne: { filter: { _id: existing._id }, update: { $set: { ...changes, updatedAt: now } } } });
          phaseSequence.push(p.id);
        } else {
          const phase = about(p.create?.label || "Phase", () => validateNewPhase(p.create || {}));
          phaseId = phase.phaseId;
          if ([...phases, ...newPhases].some(x => x.phaseId === phaseId)) bad(`Phase "${phaseId}" already exists — please import again`);
          const doc = { _id: new ObjectId(), planSlug: plan.slug, planId: plan._id, ...phase, createdAt: now };
          newPhases.push(doc);
          phaseSequence.push(String(doc._id));
        }

        for (const { id, card } of p.cards || []) {
          const name = card?.badge || card?.title || "Card";
          if (id) {
            const existing = toObjectId(id) && byId(cards, id);
            if (!existing) bad("A card was changed since the preview — please import again");
            cardSequence.push(id);
            if (!card) continue;
            const changes = about(name, () => validateCardChanges(existing, { title: card.title, badge: card.badge, sections: card.sections }));
            if (!Object.keys(changes).length) continue;
            updated++;
            cardWrites.push({ updateOne: { filter: { _id: existing._id }, update: { $set: { ...changes, updatedAt: now } } } });
          } else {
            const fields = about(name, () => validateNewCard(plan.cardType, { ...card, phase: phaseId }));
            const doc = { _id: new ObjectId(), planSlug: plan.slug, planId: plan._id, cardType: plan.cardType, createdAt: now, ...fields };
            newCards.push(doc);
            cardSequence.push(String(doc._id));
          }
        }
      }

      // Number everything in its final order; only write numbers that changed
      const number = (existing, added, sequence, writes) => {
        arrange(existing.map(x => String(x._id)), sequence).forEach((id, i) => {
          const fresh = byId(added, id);
          if (fresh) fresh.order = i + 1;
          else if (byId(existing, id).order !== i + 1) writes.push({ updateOne: { filter: { _id: new ObjectId(id) }, update: { $set: { order: i + 1 } } } });
        });
      };
      number(phases, newPhases, phaseSequence, phaseWrites);
      number(cards, newCards, cardSequence, cardWrites);

      if (newPhases.length)   await db.collection("phases").insertMany(newPhases, { session });
      if (phaseWrites.length) await db.collection("phases").bulkWrite(phaseWrites, { session });
      if (newCards.length)    await db.collection("cards").insertMany(newCards, { session });
      if (cardWrites.length)  await db.collection("cards").bulkWrite(cardWrites, { session });

      return { phases: newPhases.length, cards: newCards.length, updated };
    }, { strict: true });

    refreshSite();
    return ok(result);
  } catch (e) {
    return handleError(e);
  }
}
