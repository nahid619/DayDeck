"use client";
// components/shell/SearchPalette.js
// Search across every plan. Opens with the button or Ctrl/Cmd+K, from any page.

import { useState, useEffect, useMemo, useRef, useDeferredValue } from "react";
import { createPortal } from "react-dom";
import { useRouter }  from "next/navigation";
import useStudy       from "@/hooks/useStudy";
import { searchWords, matchesAll } from "@/lib/cardText";
import styles         from "./SearchPalette.module.css";

const LIMIT     = 40;
const REUSE_FOR = 60_000; // ask again after a minute, so new cards turn up

/** Sent when the chosen card is in the plan that is already open */
export const OPEN_CARD_EVENT = "daydeck:open-card";

export const isTyping = (el) =>
  !!el?.closest?.("input, textarea, select, [contenteditable=true]");

let cachedIndex = null; // { at, plans, cards }

async function loadIndex() {
  if (cachedIndex && Date.now() - cachedIndex.at < REUSE_FOR) return cachedIndex;
  const res = await fetch("/search-index");
  if (!res.ok) throw new Error();
  const { plans, cards } = await res.json();
  cachedIndex = {
    at: Date.now(),
    plans,
    cards: cards.map(c => {
      const title = `${c.b} ${c.t}`.toLowerCase();
      return { ...c, title, all: `${title} ${plans[c.p].title} ${c.h} ${c.x}`.toLowerCase() };
    }),
  };
  return cachedIndex;
}

/** Matches the word only where a word begins, so "api" prefers "API" to "shaping" */
const wordStart = (word) =>
  new RegExp(`(?:^|[^\\p{L}\\p{N}])(${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "u");

function search(cards, words) {
  const phrase = words.join(" ");
  const starts = words.map(wordStart);
  return cards
    .filter(c => matchesAll(c.all, words))
    .map(c => ({ c, score: (c.title.includes(phrase) ? 2 : 0) + (matchesAll(c.title, words) ? 2 : 0) + (starts.every(re => re.test(c.all)) ? 3 : 0) }))
    .sort((a, b) => b.score - a.score) // stable, so plan order is kept within a score
    .map(r => r.c);
}

/** The part of the card where a searched word was found */
function Snippet({ text, words }) {
  const lower = text.toLowerCase();
  const word  = words.find(w => wordStart(w).test(lower)) || words.find(w => lower.includes(w));
  if (!word) return null;
  const hit   = lower.match(wordStart(word));
  const at    = hit ? hit.index + hit[0].length - word.length : lower.indexOf(word);
  const start = Math.max(0, at - 30);
  return (
    <span className={styles.snippet}>
      {start > 0 && "…"}{text.slice(start, at)}
      <mark>{text.slice(at, at + word.length)}</mark>
      {text.slice(at + word.length, at + word.length + 90)}
    </span>
  );
}

export default function SearchPalette({ slashOpens = false }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    function onKey(e) {
      const combo = (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k";
      const slash = slashOpens && e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey && !isTyping(e.target);
      if (!combo && !slash) return;
      e.preventDefault();
      setOpen(o => (combo ? !o : true));
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [slashOpens]);

  return (
    <>
      <button className={styles.trigger} onClick={() => setOpen(true)} aria-label="Search all plans" title="Search all plans (Ctrl+K)">
        <span aria-hidden="true">⌕</span><span className={styles.triggerText}>Search</span><kbd className={styles.kbd}>Ctrl K</kbd>
      </button>
      {/* In <body>, so the page's own layers can never cover it */}
      {open && createPortal(<Palette onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}

function Palette({ onClose }) {
  const router = useRouter();
  const study  = useStudy();
  const [index,  setIndex]  = useState(cachedIndex);
  const [failed, setFailed] = useState(false);
  const [query,  setQuery]  = useState("");
  const [active, setActive] = useState(0);
  const listRef = useRef(null);
  const words   = searchWords(useDeferredValue(query));
  const key     = words.join(" ");

  function load() {
    setFailed(false);
    loadIndex().then(setIndex).catch(() => setFailed(!cachedIndex));
  }
  useEffect(load, []);

  // Give focus back to where it was when the box closes
  useEffect(() => {
    const before = document.activeElement;
    return () => before?.focus?.();
  }, []);

  const found = useMemo(() => {
    if (!index) return [];
    if (key) return search(index.cards, key.split(" "));
    return index.cards.filter(c => study.star[c.i] || study.review[c.i]);
  }, [index, key, study.star, study.review]);
  const shown = found.slice(0, LIMIT);

  useEffect(() => setActive(0), [key]);
  useEffect(() => {
    listRef.current?.querySelector("[aria-selected=true]")?.scrollIntoView({ block: "nearest" });
  }, [active]);

  function go(card) {
    onClose();
    const path = `/plan/${card.p}`;
    if (window.location.pathname === path) {
      window.dispatchEvent(new CustomEvent(OPEN_CARD_EVENT, { detail: card.i }));
    } else {
      router.push(`${path}?card=${card.i}`);
    }
  }

  function onKeyDown(e) {
    if (e.key === "Escape")         { e.preventDefault(); onClose(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); setActive(a => Math.min(shown.length - 1, a + 1)); }
    else if (e.key === "ArrowUp")   { e.preventDefault(); setActive(a => Math.max(0, a - 1)); }
    else if (e.key === "Enter" && shown[active]) { e.preventDefault(); go(shown[active]); }
    else if (e.key === "Tab")       { e.preventDefault(); } // keep focus in the box
  }

  return (
    <div className={styles.backdrop} onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={styles.box} role="dialog" aria-modal="true" aria-label="Search all plans" onKeyDown={onKeyDown}>
        <div className={styles.inputRow}>
          <input
            className={styles.input}
            autoFocus
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search every plan and card…"
            role="combobox"
            aria-expanded="true"
            aria-controls="search-results"
            aria-activedescendant={shown[active] ? `result-${shown[active].i}` : undefined}
          />
          <button className={styles.close} onClick={onClose} aria-label="Close search">✕</button>
        </div>

        <div className={styles.results} id="search-results" role="listbox" ref={listRef}>
          {failed && (
            <div className={styles.message}>
              Search could not be loaded. <button className={styles.retry} onClick={load}>Try again</button>
            </div>
          )}
          {!index && !failed && <div className={styles.message}>Loading…</div>}
          {index && !key && (
            <div className={styles.message}>
              {shown.length ? "Bookmarked and to review" : "Type to search. Cards you bookmark also show up here."}
            </div>
          )}
          {index && key && (
            <div className={styles.message}>
              {found.length ? `${found.length} card${found.length === 1 ? "" : "s"}${found.length > LIMIT ? ` · showing the first ${LIMIT}` : ""}` : `Nothing found for “${key}”`}
            </div>
          )}
          {shown.map((c, i) => (
            <div
              key={c.i}
              id={`result-${c.i}`}
              role="option"
              aria-selected={i === active}
              className={`${styles.result} ${i === active ? styles.active : ""}`}
              onMouseMove={() => i !== active && setActive(i)}
              onClick={() => go(c)}
            >
              <span className={styles.title}>
                {c.b && <span className={styles.badge}>{c.b}</span>}
                {c.t}
                <span className={styles.flags}>{study.done[c.i] && "✓"}{study.star[c.i] && "★"}{study.review[c.i] && "↻"}</span>
              </span>
              <span className={styles.where}>{index.plans[c.p].emoji} {index.plans[c.p].title}{c.h && ` › ${c.h}`}</span>
              {key && <Snippet text={c.x} words={words} />}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
