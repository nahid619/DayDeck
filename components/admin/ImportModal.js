"use client";
// components/admin/ImportModal.js
// Turn a Markdown document (Day 1, Day 2… / Q1, Q2… / Project 1…) into phases and
// cards. Shows exactly what will happen before anything is saved.

import { useState, useMemo } from "react";
import useMutation         from "@/hooks/useMutation";
import { parseDocument }   from "@/lib/parseDocument";
import { planImport, buildImport } from "@/lib/planImport";
import { CardView }        from "@/components/plan/DayContent";
import AdminModal          from "./AdminModal";
import styles              from "./ImportModal.module.css";

const MODES = [
  { value: "complete", label: "Add only what's missing" },
  { value: "replace",  label: "Use the document's version" },
  { value: "skip",     label: "Leave them as they are" },
];

const count = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

async function load(url) {
  const res  = await fetch(url).catch(() => null);
  const json = await res?.json().catch(() => null);
  if (res?.status === 401) throw new Error("Your session has expired — sign in again");
  if (!res?.ok || !json) throw new Error("Could not load this plan — check your connection and try again");
  return json.data;
}

export default function ImportModal({ plan, onClose, onImported }) {
  const { mutate, loading: saving, lastError } = useMutation();
  const [text,     setText]     = useState("");
  const [source,   setSource]   = useState(null); // { doc, phases, cards }
  const [extras,   setExtras]   = useState(false);
  const [mode,     setMode]     = useState("complete");
  const [excluded, setExcluded] = useState(() => new Set());
  const [viewing,  setViewing]  = useState(null);
  const [reading,  setReading]  = useState(false);
  const [error,    setError]    = useState("");

  const preview = useMemo(
    () => source && planImport(source.doc, source, { withExtras: extras }),
    [source, extras]
  );

  async function read(content) {
    setError(""); setReading(true);
    try {
      const doc = parseDocument(content);
      if (!doc.phases.length) throw new Error("No cards found. The document needs headings such as “### Day 1 — Title” or “### Q1 — Title”.");
      const slug = encodeURIComponent(plan.slug);
      const [phases, cards] = await Promise.all([load(`/api/phases?planSlug=${slug}`), load(`/api/cards?planSlug=${slug}`)]);
      setExcluded(new Set()); setViewing(null);
      setSource({ doc, phases, cards });
    } catch (e) {
      setError(e.message);
    } finally {
      setReading(false);
    }
  }

  async function handleFile(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (/\.(docx?|pdf|xlsx?|pptx?|zip|png|jpe?g)$/i.test(file.name)) { setError("Please choose a Markdown (.md) or text file"); return; }
    read(await file.text());
  }

  /** What will happen to a card with the current choices; null = nothing */
  const actionFor = (it) =>
    it.status === "new" ? "new" :
    mode === "replace"  ? (it.replace ? "replace" : null) :
    mode === "complete" ? (it.add ? "update" : null) : null;

  function toggle(keys, include) {
    setExcluded(prev => {
      const next = new Set(prev);
      keys.forEach(k => (include ? next.delete(k) : next.add(k)));
      return next;
    });
  }

  const items    = preview?.flatMap(p => p.cards) || [];
  const chosen   = items.filter(it => actionFor(it) && !excluded.has(it.key));
  const adding   = chosen.filter(it => it.status === "new").length;
  const changing = chosen.length - adding;
  const totals   = { new: 0, partial: 0, complete: 0 };
  items.forEach(it => totals[it.status]++);
  const filling  = mode === "skip" ? 0 : (preview || []).filter(p => Object.keys(p.fill || {}).length).length;

  async function handleImport() {
    setError("");
    const result = await mutate("/api/import", "POST", buildImport(plan.slug, preview, { mode, excluded }));
    if (!result) { setError(`${lastError.current || "Import failed"}. Nothing was saved.`); return; }
    onImported(result);
  }

  return (
    <AdminModal
      open
      title={`Import into ${plan.title}`}
      onClose={onClose}
      onConfirm={source ? handleImport : () => read(text)}
      confirmLabel={!source ? "Read Text" : adding ? `Add ${count(adding, "Card")}${changing ? ` & Update ${changing}` : ""}` : changing ? `Update ${count(changing, "Card")}` : filling ? "Update Phases" : "Nothing to Import"}
      confirmDisabled={source ? !chosen.length && !filling : !text.trim()}
      loading={saving || reading}
      loadingLabel={saving ? "Importing…" : "Reading…"}
      error={error}
      isDirty={!!source && !saving}
    >
      {!source ? (
        <div className={styles.start}>
          <p className={styles.help}>
            Choose a study guide written in Markdown. Every heading like <code>### Day 1 — Title</code>,{" "}
            <code>### Q1 — Title</code> or <code>### Project 1 — Title</code> becomes a card, and the headings above them become phases.
            You will see everything before it is saved.
          </p>
          <label className={styles.file}>
            ↑ Choose Document (.md)
            <input type="file" accept=".md,.markdown,.txt,text/markdown,text/plain" onChange={handleFile} />
          </label>
          <textarea
            className={styles.paste} rows={7} value={text} aria-label="Document text"
            onChange={e => setText(e.target.value)} placeholder="…or paste the document's text here"
          />
        </div>
      ) : (
        <>
          <div className={styles.summary}>
            <strong>{count(items.length, "card")} in {count(preview.length, "phase")}</strong>
            <span className={styles.new}>{totals.new} new</span>
            <span className={styles.partial}>{totals.partial} incomplete</span>
            <span className={styles.complete}>{totals.complete} already complete</span>
          </div>

          {source.doc.warnings.map(w => <p key={w} className={styles.warning}>⚠ {w}</p>)}

          <div className={styles.options}>
            {totals.partial + totals.complete > 0 && (
              <label>
                Cards you already have:{" "}
                <select value={mode} onChange={e => setMode(e.target.value)}>
                  {MODES.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
                </select>
              </label>
            )}
            {source.doc.extras.length > 0 && (
              <label>
                <input type="checkbox" checked={extras} onChange={e => { setExtras(e.target.checked); setViewing(null); }} />{" "}
                Also add {count(source.doc.extras.length, "general section")} ({source.doc.extras.slice(0, 2).map(x => x.title).join(", ")}{source.doc.extras.length > 2 && "…"}) as a “Guide” phase
              </label>
            )}
          </div>

          {preview.map(p => {
            const usable = p.cards.filter(actionFor);
            const on     = usable.filter(it => !excluded.has(it.key));
            return (
              <details key={p.key} className={styles.phase} open={preview.length <= 2}>
                <summary>
                  <input
                    type="checkbox" aria-label={`Include ${p.label}`} disabled={!usable.length}
                    checked={usable.length > 0 && on.length === usable.length}
                    ref={el => { if (el) el.indeterminate = on.length > 0 && on.length < usable.length; }}
                    onChange={e => toggle(usable.map(it => it.key), e.target.checked)}
                    onClick={e => e.stopPropagation()}
                  />
                  <span className={styles.phaseName}>{p.label}{p.title && p.title !== p.label && ` — ${p.title}`}</span>
                  {p.create && <span className={styles.new}>new phase</span>}
                  <span className={styles.count}>{on.length} of {p.cards.length}</span>
                </summary>
                {p.cards.map(it => {
                  const action = actionFor(it);
                  const shown  = action === "replace" ? it.replace : it.add || it.existing;
                  return (
                    <div key={it.key} className={styles.card}>
                      <div className={styles.row}>
                        <input
                          type="checkbox" aria-label={`Include ${it.badge || it.title}`} disabled={!action}
                          checked={!!action && !excluded.has(it.key)}
                          onChange={e => toggle([it.key], e.target.checked)}
                        />
                        <span className={styles.name}>{it.badge && <b>{it.badge}</b>} {it.title}</span>
                        <span className={styles[it.status]}>{it.status === "partial" ? "incomplete" : it.status}</span>
                        <button className={styles.view} onClick={() => setViewing(v => (v === it.key ? null : it.key))} aria-expanded={viewing === it.key}>
                          {viewing === it.key ? "Hide" : "View"}
                        </button>
                      </div>
                      {action === "update"  && <div className={styles.changes}>{it.changes.join(" · ")}</div>}
                      {action === "replace" && <div className={styles.changes}>Text and formatting from the document; your own links and extra sections stay</div>}
                      {viewing === it.key && <div className={styles.preview}><CardView cardType={plan.cardType} card={shown} /></div>}
                    </div>
                  );
                })}
              </details>
            );
          })}
        </>
      )}
    </AdminModal>
  );
}
