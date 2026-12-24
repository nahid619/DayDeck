"use client";
// components/admin/MoveCardModal.js
// Send a card to another phase, or to any place in its own (also where dragging
// is awkward: on phones, and in long lists).

import { useState } from "react";
import useFetch     from "@/hooks/useFetch";
import useMutation  from "@/hooks/useMutation";
import AdminModal   from "./AdminModal";
import styles       from "./CardsManager.module.css";

export default function MoveCardModal({ plan, phase, card, summary, onClose, onMoved }) {
  const slug = encodeURIComponent(plan.slug);
  const { data: phases, error: phasesError } = useFetch(`/api/phases?planSlug=${slug}`);
  const { data: cards,  error: cardsError }  = useFetch(`/api/cards?planSlug=${slug}`);
  const { mutate, loading, lastError } = useMutation();
  const [target, setTarget] = useState(phase.phaseId);
  const [after,  setAfter]  = useState("end"); // "start" | "end" | card id
  const [error,  setError]  = useState("");

  const others = (cards || []).filter(c => c.phase === target && c._id !== card._id);

  async function handleMove() {
    setError("");
    const previous = after === "start" ? null : after === "end" ? others[others.length - 1]?._id || null : after;
    const result = await mutate("/api/cards/move", "POST", { id: card._id, phase: target, after: previous });
    if (!result) { setError(lastError.current || "Failed to move card"); return; }
    onMoved(target === phase.phaseId ? "Card moved" : `Card moved to ${result.phase}`);
  }

  return (
    <AdminModal
      open title="Move Card" onClose={onClose} onConfirm={handleMove}
      confirmLabel="Move Card" loadingLabel="Moving…" loading={loading}
      confirmDisabled={!phases || !cards}
      error={error || phasesError || cardsError || ""}
    >
      <div className={styles.cardForm}>
        <p className={styles.moveCard}><strong>{summary(card)}</strong></p>
        <div className={styles.fieldRow}>
          <label className={styles.fieldLabel} htmlFor="move-phase">Phase</label>
          <select id="move-phase" className={styles.input} value={target} onChange={e => { setTarget(e.target.value); setAfter("end"); }}>
            {(phases || [phase]).map(p => <option key={p.phaseId} value={p.phaseId}>{p.label}{p.title && p.title !== p.label ? ` — ${p.title}` : ""}</option>)}
          </select>
        </div>
        <div className={styles.fieldRow}>
          <label className={styles.fieldLabel} htmlFor="move-after">Position</label>
          <select id="move-after" className={styles.input} value={after} onChange={e => setAfter(e.target.value)}>
            <option value="start">At the top</option>
            <option value="end">At the end</option>
            {others.slice(0, -1).map(c => <option key={c._id} value={c._id}>After {c.badge ? `${c.badge} — ` : ""}{summary(c)}</option>)}
          </select>
        </div>
      </div>
    </AdminModal>
  );
}
