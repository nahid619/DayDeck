"use client";
// components/plan/CodePanel.js
// CodeDeck beside the card. Closing only hides it, so the code is still there
// when it is opened again. On tablets and phones it covers the card instead.

import { useState } from "react";
import styles       from "./CodePanel.module.css";

export default function CodePanel({ url, open, onClose }) {
  const [loaded, setLoaded] = useState(false);

  return (
    <aside className={styles.panel} hidden={!open} aria-label="Code window">
      <div className={styles.header}>
        <span className={styles.title}>{"</>"} Code window</span>
        <a className={styles.btn} href={url} target="_blank" rel="noopener">New tab ↗</a>
        <button className={styles.btn} onClick={onClose}>✕ Close</button>
      </div>
      <div className={styles.frameBox}>
        {!loaded && <div className={styles.loading}>Opening CodeDeck…</div>}
        <iframe
          className={styles.frame}
          src={url}
          title="CodeDeck code editor"
          allow="clipboard-read; clipboard-write"
          onLoad={() => setLoaded(true)}
        />
      </div>
    </aside>
  );
}
