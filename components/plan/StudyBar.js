"use client";
// components/plan/StudyBar.js
// The visitor's own controls on a card: complete, bookmark, review later, notes.

import { useState, useEffect, useRef } from "react";
import useStudy from "@/hooks/useStudy";
import { toggle, markDone, setNote, getStudy } from "@/lib/studyStore";
import styles from "./StudyBar.module.css";

function Toggle({ on, onClick, icon, label, keyHint }) {
  return (
    <button
      className={`${styles.btn} ${on ? styles.on : ""}`}
      onClick={onClick}
      aria-pressed={on}
      title={`${label} (${keyHint})`}
    >
      <span aria-hidden="true">{icon}</span> {label}
    </button>
  );
}

export default function StudyBar({ cardId }) {
  const study = useStudy();
  const done   = !!study.done[cardId];
  const star   = !!study.star[cardId];
  const review = !!study.review[cardId];

  return (
    <div className={styles.bar}>
      <Toggle on={done}   onClick={() => toggle("done", cardId)}   icon={done ? "✓" : "○"} label={done ? "Completed" : "Mark complete"} keyHint="C" />
      <Toggle on={star}   onClick={() => toggle("star", cardId)}   icon={star ? "★" : "☆"} label={star ? "Bookmarked" : "Bookmark"}     keyHint="B" />
      <Toggle on={review} onClick={() => toggle("review", cardId)} icon="↻"                label={review ? "To review" : "Review later"} keyHint="R" />
    </div>
  );
}

/** Private note; saved shortly after typing stops, and whenever the card closes. */
export function NoteBox({ cardId }) {
  const [text, setText] = useState(() => getStudy().notes[cardId] || "");
  const latest = useRef(text);
  const dirty  = useRef(false);

  function save() {
    if (!dirty.current) return;
    dirty.current = false;
    setNote(cardId, latest.current);
  }

  useEffect(() => {
    const t = setTimeout(save, 500);
    return () => clearTimeout(t);
  }, [text]); // eslint-disable-line

  useEffect(() => {
    window.addEventListener("pagehide", save);
    return () => { window.removeEventListener("pagehide", save); save(); };
  }, []); // eslint-disable-line

  return (
    <div className={styles.note}>
      <label className={styles.noteLabel} htmlFor="card-note">My note</label>
      <textarea
        id="card-note"
        className={styles.noteInput}
        rows={3}
        maxLength={5000}
        value={text}
        onChange={e => { latest.current = e.target.value; dirty.current = true; setText(e.target.value); }}
        onKeyDown={e => { if (e.key === "Escape") e.currentTarget.blur(); }}
        placeholder="Your own takeaway… Only you can see it. Saved in this browser."
      />
    </div>
  );
}

export function FinishButton({ cardId, hasNext, onNext }) {
  const done = !!useStudy().done[cardId];
  if (done && !hasNext) return null;
  return (
    <button className={styles.finish} onClick={() => { markDone(cardId); if (hasNext) onNext(); }}>
      {done ? "Next card →" : hasNext ? "✓ Mark complete & next →" : "✓ Mark complete"}
    </button>
  );
}

export function ProgressBar({ done, total }) {
  const percent = total ? Math.round((done / total) * 100) : 0;
  return (
    <div className={styles.progress} role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={`${done} of ${total} cards completed`}>
      <div className={styles.track}><div className={styles.fill} style={{ width: `${percent}%` }} /></div>
      <span className={styles.percent}>{done}/{total} · {percent}%</span>
    </div>
  );
}
