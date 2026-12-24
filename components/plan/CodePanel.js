"use client";
// components/plan/CodePanel.js
// CodeDeck beside the card. Closing only hides it, so a running program goes on.
// On tablets and phones it covers the card instead.

import { useEffect, useRef, useState } from "react";
import { CODEDECK, codeWindowState, codeWindowUrl } from "@/lib/codeWindow";
import { cardTitle } from "@/lib/cardText";
import styles        from "./CodePanel.module.css";

const currentTheme = () => document.documentElement.getAttribute("data-theme") || "dark";

export default function CodePanel({ plan, card, open, onClose }) {
  const frameRef = useRef(null);
  const [loaded, setLoaded] = useState(false);
  const [theme,  setTheme]  = useState(currentTheme); // only rendered after a click, never on the server

  // The theme button lives in the top bar, which this panel knows nothing about
  useEffect(() => {
    const observer = new MutationObserver(() => setTheme(currentTheme()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);

  const url = codeWindowUrl(codeWindowState(plan, card, cardTitle(card, plan.cardType), theme));
  // The frame keeps its first address. A new one would load CodeDeck again and stop
  // a running program, so later changes are sent as messages.
  const [firstUrl] = useState(url);

  useEffect(() => {
    if (!loaded) return;
    const state = Object.fromEntries(new URL(url).searchParams);
    frameRef.current.contentWindow.postMessage({ type: "codedeck:open", ...state }, CODEDECK);
  }, [loaded, url]);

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
          ref={frameRef}
          className={styles.frame}
          src={firstUrl}
          title="CodeDeck code editor"
          allow="clipboard-read; clipboard-write"
          onLoad={() => setLoaded(true)}
        />
      </div>
    </aside>
  );
}
