"use client";
// components/admin/CardsManager.js
// Full CRUD for cards inside a selected phase.
// Renders dynamic form fields based on plan.cardType using CARD_FIELDS from cardSchema.

import { useState, useEffect, useRef } from "react";
import { CARD_TYPES, CARD_FIELDS } from "@/lib/cardSchema";
import useFetch    from "@/hooks/useFetch";
import useMutation from "@/hooks/useMutation";
import AdminModal  from "./AdminModal";
import SmartPaste  from "./SmartPaste";
import MoveCardModal from "./MoveCardModal";
import ErrorBoundary from "@/components/ErrorBoundary";
import { CardView }  from "@/components/plan/DayContent";
import styles      from "./CardsManager.module.css";

export default function CardsManager({ plan, phase, onCountsChanged, onToast }) {
  const url = `/api/cards?planSlug=${encodeURIComponent(plan.slug)}&phase=${encodeURIComponent(phase.phaseId)}`;
  const { data, loading, refetch } = useFetch(url);
  const { mutate, loading: saving, lastError } = useMutation();

  const [modal,          setModal]          = useState(null);
  const [formData,       setFormData]       = useState({});
  const [error,          setError]          = useState("");
  const [showAll,        setShowAll]        = useState(false);
  const [deleteError,    setDeleteError]    = useState("");
  const [showSmartPaste, setShowSmartPaste] = useState(false);
  const [isDirty,        setIsDirty]        = useState(false);
  const [tab,            setTab]            = useState("edit");  // "edit" | "preview"
  const [copyOf,         setCopyOf]         = useState(null);    // the card being duplicated
  const [cards,          setCards]          = useState(null);    // `data`, plus a drag not saved yet

  const dragIdx = useRef(null);
  const [dragOver, setDragOver] = useState(null);

  useEffect(() => { setCards(data); }, [data]);

  // Reset when phase changes
  useEffect(() => { setModal(null); setError(""); setShowAll(false); }, [phase._id]);

  const blankCard = () => ({
    planSlug: plan.slug,
    planId:   plan._id,
    cardType: plan.cardType,
    phase:    phase.phaseId,
    ...(plan.cardType === CARD_TYPES.STORIES && { part: phase.phaseId }),
    // Required on day-plan cards, and nearly always the phase's own label
    ...(plan.cardType === CARD_TYPES.DAY_PLAN && { weekLabel: phase.label }),
  });

  // Strip blank {label:"",url:""} placeholder rows from flex "link" sections before saving
  // (kept in editable state so the "+ Add Link" row stays visible while typing).
  function cleanFlexLinkSections(data) {
    if (!Array.isArray(data.sections)) return data;
    return {
      ...data,
      sections: data.sections.map(sec => {
        if (sec.type !== "link") return sec;
        const cleaned = (sec.content || "")
          .split("\n")
          .map(l => l.trim())
          .filter(Boolean)
          .filter(line => {
            const idx = line.indexOf("|");
            const label = idx === -1 ? line : line.slice(0, idx).trim();
            const url   = idx === -1 ? ""   : line.slice(idx + 1).trim();
            return label || url;
          })
          .join("\n");
        return { ...sec, content: cleaned };
      }),
    };
  }

  /* ── Add ── */
  function openAdd() {
    setFormData(blankCard()); setCopyOf(null); setTab("edit"); setError(""); setIsDirty(false); setModal("add");
  }

  /* ── Smart Paste ── */
  function openSmartPaste() {
    setError("");
    setShowSmartPaste(true);
  }

  function handleSmartParsed(card) {
    setFormData({ ...blankCard(), ...card });
    setCopyOf(null); setTab("edit"); setError("");
    setIsDirty(true); // nothing is saved yet, so closing would lose the import
    setShowSmartPaste(false);
    setModal("add");
  }

  /* ── Duplicate ── */
  function openCopy(card, e) {
    e.stopPropagation();
    const { _id, order, createdAt, updatedAt, ...copy } = card;
    setFormData(copy); setCopyOf(card); setTab("edit"); setError("");
    setIsDirty(true); setModal("add");
  }

  /* ── Drag to reorder ── */
  async function onDrop(to) {
    const from = dragIdx.current;
    setDragOver(null);
    if (from === null || from === to) return;
    const next = [...cards];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    setCards(next); // show it at once; the server's list follows
    const result = await mutate("/api/cards/move", "POST", {
      id: moved._id, phase: phase.phaseId, after: next[to - 1]?._id || null,
    });
    if (!result) { setCards(data); onToast(lastError.current || "Card order was not saved", "error"); }
    refetch();
    if (result) onToast("Card order updated");
  }

  async function handleAdd() {
    setError("");
    const result = await mutate("/api/cards", "POST", {
      ...cleanFlexLinkSections(formData),
      ...(copyOf && { copyOf: copyOf._id }),
    });
    if (!result) { setError(lastError.current || "Failed to create card"); return; }
    // A copy belongs next to its original, not at the end of the phase
    if (copyOf && result.phase === copyOf.phase) {
      await mutate("/api/cards/move", "POST", { id: result._id, phase: result.phase, after: copyOf._id });
    }
    refetch(); onCountsChanged(); setModal(null);
    onToast(copyOf ? "Copy created" : "Card created");
  }

  /* ── Edit ── */
  function openEdit(card, e) {
    e.stopPropagation();
    setFormData({ ...card }); setTab("edit"); setError(""); setIsDirty(false); setModal("edit");
  }

  async function handleEdit() {
    setError("");
    const result = await mutate(`/api/cards/${formData._id}`, "PUT", cleanFlexLinkSections(formData));
    if (!result) { setError(lastError.current || "Failed to update card"); return; }
    refetch(); setModal(null);
    onToast("Card updated");
  }

  /* ── Delete ── */
  function openDelete(card, e) {
    e.stopPropagation();
    setFormData(card); setDeleteError(""); setModal("delete");
  }

  async function handleDelete() {
    setDeleteError("");
    const res = await mutate(`/api/cards/${formData._id}`, "DELETE");
    if (!res) { setDeleteError(lastError.current || "Failed to delete card — try again"); return; }
    refetch(); onCountsChanged(); setModal(null);
    onToast("Card deleted", "error");
  }

  function cardSummary(card) {
    if (plan.cardType === CARD_TYPES.DAY_PLAN)  return `Day ${card.day || card.order} — ${card.topic || ""}`;
    if (plan.cardType === CARD_TYPES.STORIES)   return `#${card.storyId} — ${card.title || ""}`;
    if (plan.cardType === CARD_TYPES.FLEX)       return card.title || `Flex card #${card.order}`;
    return card.title || card.topic || `Entry #${card.order}`;
  }

  return (
    <div className={styles.wrap}>
      {/* Header */}
      <div className={styles.panelHdr}>
        <div className={styles.hdrLeft}>
          <span className={styles.phaseId}>{phase.phaseId}</span>
          <span className={styles.phaseLabel}>{phase.label}</span>
          <span className={styles.cardCount}>{(cards || []).length} cards</span>
        </div>
        <button className={styles.addBtn} onClick={openAdd}>+ Card</button>
        <button className={styles.smartBtn} onClick={openSmartPaste}>✦ Smart Paste</button>
      </div>

      {/* Cards list */}
      <div className={styles.cardsList}>
        {loading && <div className={styles.loading}>Loading…</div>}
        {!loading && (!cards || cards.length === 0) && (
          <div className={styles.empty}>
            No cards in this phase yet. Add the first one!
          </div>
        )}
        {(cards || []).map((card, i) => (
          <div
            key={card._id}
            className={`${styles.cardItem} ${dragOver === i ? styles.dragOver : ""}`}
            draggable
            onDragStart={() => { dragIdx.current = i; }}
            onDragEnter={() => setDragOver(i)}
            onDragOver={e => e.preventDefault()}
            onDragEnd={() => { dragIdx.current = null; setDragOver(null); }}
            onDrop={() => onDrop(i)}
          >
            <span className={styles.dragHandle} title="Drag to reorder" aria-hidden="true">⠿</span>
            <div className={styles.cardLeft}>
              <span className={styles.cardOrder}>
                {plan.cardType === CARD_TYPES.DAY_PLAN  && (card.day || card.order)}
                {plan.cardType === CARD_TYPES.STORIES   && `#${card.storyId || card.order}`}
                {plan.cardType === CARD_TYPES.REFERENCE && (card.modNum || card.order || "—")}
                {plan.cardType === CARD_TYPES.FLEX       && (card.badge || `Q${card.order ?? 1}`)}
              </span>
              <div className={styles.cardInfo}>
                <span className={styles.cardTitle}>{cardSummary(card)}</span>
                {plan.cardType === CARD_TYPES.DAY_PLAN && card.effort && (
                  <span className={`${styles.effortBadge} ${styles[`effort_${card.effort}`]}`}>
                    {card.effort}
                  </span>
                )}
                {plan.cardType === CARD_TYPES.STORIES && card.sectionTitle && (
                  <span className={styles.sectionBadge}>{card.sectionTitle}</span>
                )}
              </div>
            </div>
            <div className={styles.cardActions}>
              <button className={styles.iconBtn} onClick={e => openEdit(card, e)} title="Edit">✎</button>
              <button className={styles.iconBtn} onClick={e => openCopy(card, e)} title="Duplicate">⧉</button>
              <button className={styles.iconBtn} onClick={() => { setFormData(card); setModal("move"); }} title="Move to…">⇄</button>
              <button className={`${styles.iconBtn} ${styles.iconBtnDanger}`} onClick={e => openDelete(card, e)} title="Delete">✕</button>
            </div>
          </div>
        ))}
      </div>

      {/* Add / Edit modal */}
      <AdminModal
        open={modal === "add" || modal === "edit"}
        title={modal === "edit" ? "Edit Card" : `${copyOf ? "Duplicate" : "Add"} Card — ${phase.label}`}
        onClose={() => setModal(null)}
        onConfirm={modal === "add" ? handleAdd : handleEdit}
        confirmLabel={modal === "add" ? "Create Card" : "Save Changes"}
        loading={saving} error={error} isDirty={isDirty}
      >
        <div className={styles.formTabs} role="tablist">
          {[["edit", "Edit"], ["preview", "Preview"]].map(([value, label]) => (
            <button
              key={value} type="button" role="tab" aria-selected={tab === value}
              className={`${styles.formTab} ${tab === value ? styles.formTabOn : ""}`}
              onClick={() => setTab(value)}
            >{label}</button>
          ))}
        </div>
        {tab === "preview" ? (
          <div className={styles.preview}>
            <ErrorBoundary><CardView cardType={plan.cardType} card={formData} /></ErrorBoundary>
          </div>
        ) : (
          <CardForm
            showAll={showAll}
            onToggleShowAll={() => setShowAll(s => !s)}
            data={formData}
            onChange={update => { setFormData(update); setIsDirty(true); }}
            cardType={plan.cardType}
          />
        )}
      </AdminModal>

      {modal === "move" && (
        <MoveCardModal
          plan={plan} phase={phase} card={formData} summary={cardSummary}
          onClose={() => setModal(null)}
          onMoved={message => { setModal(null); refetch(); onToast(message); }}
        />
      )}

      {/* Delete confirm */}
      <AdminModal
        open={modal === "delete"}
        title="Delete Card"
        onClose={() => setModal(null)}
        onConfirm={handleDelete}
        confirmLabel="Yes, Delete"
        confirmDanger loading={saving}
        error={deleteError}
      >
        <p className={styles.deleteWarning}>
          Delete <strong>{cardSummary(formData)}</strong>? This cannot be undone.
        </p>
      </AdminModal>

      {/* Smart Paste — paste raw text, AI parses → opens Add Card pre-filled */}
      {showSmartPaste && (
        <SmartPaste
          cardType={plan.cardType}
          onParsed={handleSmartParsed}
          onClose={() => setShowSmartPaste(false)}
        />
      )}
    </div>
  );
}

/* ── Dynamic card form ───────────────────────────────── */
function CardForm({ data, onChange, cardType, showAll, onToggleShowAll }) {
  const fields = CARD_FIELDS[cardType] || [];
  const set     = (k, v) => onChange(p => ({ ...p, [k]: v }));

  const hiddenCount = fields.filter(f =>
    f.optional && !showAll && !data[f.key] && data[f.key] !== 0
  ).length;

  return (
    <div className={styles.cardForm}>
      {fields.map(field => {
        if (field.optional && !showAll && !data[field.key] && data[field.key] !== 0) {
          return null;
        }
        return (
          <CardField
            key={field.key}
            field={field}
            value={data[field.key]}
            onChange={v => set(field.key, v)}
          />
        );
      })}
      {hiddenCount > 0 && (
        <button
          type="button"
          className={styles.showAllBtn}
          onClick={onToggleShowAll}
        >
          + Show {hiddenCount} optional field{hiddenCount !== 1 ? "s" : ""}
        </button>
      )}
      {showAll && hiddenCount === 0 && (
        <button
          type="button"
          className={styles.showAllBtn}
          onClick={onToggleShowAll}
        >
          − Hide optional fields
        </button>
      )}
    </div>
  );
}

function CardField({ field, value, onChange }) {
  const { key, label, type, hint, options, required } = field;

  const labelEl = (
    <label className={styles.fieldLabel}>
      {label}{required && <span className={styles.req}> *</span>}
      {hint && <span className={styles.fieldHint}> — {hint}</span>}
    </label>
  );

  // Imported cards can hold structured data in a plain field (e.g. API-guide "sec").
  // A text box would show "[object Object]" and overwrite it, so show it read-only.
  if (value && typeof value === "object" && !Array.isArray(value)) return (
    <div className={styles.fieldRow}>
      {labelEl}
      <textarea className={styles.textarea} rows={4} readOnly value={JSON.stringify(value, null, 2)}
        style={{ opacity: 0.6, fontFamily: "monospace", fontSize: "0.85em" }} />
      <span className={styles.fieldHint}>Imported structured data — read-only here, kept as it is when you save</span>
    </div>
  );

  if (type === "text") return (
    <div className={styles.fieldRow}>
      {labelEl}
      <input className={styles.input} value={value || ""}
        onChange={e => onChange(e.target.value)} />
    </div>
  );

  if (type === "number") return (
    <div className={styles.fieldRow}>
      {labelEl}
      <input className={styles.input} type="number" value={value ?? ""}
        onChange={e => onChange(e.target.value === "" ? "" : Number(e.target.value))} />
    </div>
  );

  if (type === "textarea") return (
    <div className={styles.fieldRow}>
      {labelEl}
      <textarea className={styles.textarea} rows={3} value={value || ""}
        onChange={e => onChange(e.target.value)} />
    </div>
  );

  if (type === "select") return (
    <div className={styles.fieldRow}>
      {labelEl}
      <select className={styles.input} value={value || ""}
        onChange={e => onChange(e.target.value)}>
        <option value="">— select —</option>
        {(options || []).map(o => <option key={o} value={o}>{o}</option>)}
      </select>
    </div>
  );

  if (type === "tags") return (
    <div className={styles.fieldRow}>
      {labelEl}
      <TagsInput value={Array.isArray(value) ? value : []} onChange={onChange} />
    </div>
  );

  if (type === "sources") return (
    <div className={styles.fieldRow}>
      {labelEl}
      <SourcesInput value={Array.isArray(value) ? value : []} onChange={onChange} />
    </div>
  );

  if (type === "flex-sections") return (
    <div className={styles.fieldRow}>
      {labelEl}
      <FlexSectionsInput value={Array.isArray(value) ? value : []} onChange={onChange} />
    </div>
  );

  return null;
}

/** Text for one tag. Imported "concepts"/"core" items can be objects — React
    cannot render those directly — so show their main field instead. */
function tagText(tag) {
  if (tag === null || typeof tag !== "object") return String(tag);
  const main = tag.concept || tag.title || tag.aspect || tag.step || tag.name;
  return typeof main === "string" ? main : JSON.stringify(tag);
}

/* ── Tags input — dynamic array of strings (object items are kept untouched) ── */
function TagsInput({ value, onChange }) {
  const [draft, setDraft] = useState("");

  function add() {
    const t = draft.trim();
    if (t && !value.includes(t)) onChange([...value, t]);
    setDraft("");
  }

  function remove(i) { onChange(value.filter((_, idx) => idx !== i)); }

  return (
    <div className={styles.tagsWrap}>
      <div className={styles.tagsList}>
        {value.map((tag, i) => (
          <span key={i} className={styles.tag}>
            <span title={typeof tag === "object" ? JSON.stringify(tag, null, 2) : undefined}>{tagText(tag)}</span>
            <button className={styles.tagRemove} onClick={() => remove(i)}>×</button>
          </span>
        ))}
      </div>
      <div className={styles.tagInputRow}>
        <input
          className={styles.input}
          value={draft}
          placeholder="Type and press Enter or Add"
          onChange={e => setDraft(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
          onBlur={add} // so text left in the box isn't lost when saving
        />
        <button className={styles.tagAddBtn} onClick={add}>Add</button>
      </div>
    </div>
  );
}


/* ── Flex Sections input — dynamic array of {label, type, content} ── */
function FlexSectionsInput({ value, onChange }) {
  const BLANK = { label: "", type: "text", content: "" };

  function addSection()       { onChange([...value, { ...BLANK }]); }
  function removeSection(i)   { onChange(value.filter((_, idx) => idx !== i)); }
  function moveUp(i)          { if (i === 0) return; const n=[...value]; [n[i-1],n[i]]=[n[i],n[i-1]]; onChange(n); }
  function moveDown(i)        { if (i === value.length-1) return; const n=[...value]; [n[i],n[i+1]]=[n[i+1],n[i]]; onChange(n); }
  function update(i, k, v)    { const n=[...value]; n[i]={...n[i],[k]:v}; onChange(n); }

  const typeHints = {
    text: "Free paragraph. Newlines are preserved.",
    list: "One item per line — renders as a numbered list.",
    code: "Monospace code block — paste code or commands here.",
    link: "Add a row per link — enter the display text and the URL. Click the text to open in a new tab.",
  };

  return (
    <div style={{display:"flex",flexDirection:"column",gap:"10px",width:"100%"}}>
      {value.map((sec, i) => (
        <div key={i} style={{
          border:"1px solid var(--border)",borderRadius:"6px",
          padding:"10px 12px",display:"flex",flexDirection:"column",gap:"6px",
          background:"var(--surf2)"
        }}>
          <div style={{display:"flex",gap:"6px",alignItems:"center"}}>
            <input
              className={styles.input}
              value={sec.label || ""}
              onChange={e => update(i,"label",e.target.value)}
              placeholder="Section label (e.g. Algorithm, Problem, What to learn)"
              style={{flex:1}}
            />
            <select
              className={styles.input}
              value={sec.type || "text"}
              onChange={e => update(i,"type",e.target.value)}
              style={{width:"90px",flexShrink:0}}
              title={typeHints[sec.type || "text"]}
            >
              <option value="text">text</option>
              <option value="list">list</option>
              <option value="code">code</option>
              <option value="link">link</option>
            </select>
            <button className={styles.iconBtn} onClick={() => moveUp(i)}   title="Move up">↑</button>
            <button className={styles.iconBtn} onClick={() => moveDown(i)} title="Move down">↓</button>
            <button className={`${styles.iconBtn} ${styles.iconBtnDanger}`} onClick={() => removeSection(i)} title="Remove">✕</button>
          </div>
          <div style={{fontSize:"0.75em",opacity:0.55,paddingLeft:"2px"}}>
            {typeHints[sec.type || "text"]}
          </div>
          {sec.type === "link" ? (
            <LinksInput content={sec.content} onChange={v => update(i, "content", v)} />
          ) : (
            <textarea
              className={styles.textarea}
              rows={sec.type === "code" ? 5 : 3}
              value={sec.content || ""}
              onChange={e => update(i,"content",e.target.value)}
              placeholder={
                sec.type === "list" ? "First item\nSecond item\nThird item" :
                sec.type === "code" ? "paste code here..." :
                "Section content..."
              }
              style={sec.type === "code" ? {fontFamily:"monospace",fontSize:"0.85em"} : {}}
            />
          )}
        </div>
      ))}
      <button className={styles.srcAddBtn} onClick={addSection}>+ Add Section</button>
    </div>
  );
}
/* ── Links input (for flex "link" sections) — dynamic array of {label, url} rows,
   stored/serialized into the section's `content` string as "Label | URL" per line
   so the viewer's existing parser (DayContent.js) needs no changes. ── */
function parseLinkContent(content) {
  return (content || "")
    .split("\n")
    .map(l => l.trim())
    .filter(Boolean)
    .map(line => {
      const idx = line.indexOf("|");
      if (idx === -1) return { label: line, url: "" };
      return { label: line.slice(0, idx).trim(), url: line.slice(idx + 1).trim() };
    });
}

function serializeLinkContent(links) {
  return links
    .map(l => `${l.label || ""} | ${l.url || ""}`)
    .join("\n");
}

function LinksInput({ content, onChange }) {
  const links = parseLinkContent(content);
  const rows = links.length ? links : [{ label: "", url: "" }];

  function updateRow(i, k, v) {
    const next = rows.map((r, idx) => idx === i ? { ...r, [k]: v } : r);
    onChange(serializeLinkContent(next));
  }
  function addRow()        { onChange(serializeLinkContent([...rows, { label: "", url: "" }])); }
  function removeRow(i)    { onChange(serializeLinkContent(rows.filter((_, idx) => idx !== i))); }

  return (
    <div className={styles.sourcesWrap}>
      {rows.map((row, i) => (
        <div key={i} className={styles.sourceRow}>
          <input className={styles.input} value={row.label}
            onChange={e => updateRow(i, "label", e.target.value)}
            placeholder="Display text (e.g. What is DevOps)" style={{flex:2}} />
          <input className={styles.input} value={row.url}
            onChange={e => updateRow(i, "url", e.target.value)}
            placeholder="https://example.com" style={{flex:3}} />
          <button className={`${styles.iconBtn} ${styles.iconBtnDanger}`}
            onClick={() => removeRow(i)} title="Remove link">✕</button>
        </div>
      ))}
      <button className={styles.srcAddBtn} onClick={addRow}>+ Add Link</button>
    </div>
  );
}

/* ── Sources input — dynamic array of {t, u, b} objects ── */
function SourcesInput({ value, onChange }) {
  const BLANK_SRC = { t:"", u:"", b:"docs" };

  function addSrc() { onChange([...value, { ...BLANK_SRC }]); }
  function removeSrc(i) { onChange(value.filter((_, idx) => idx !== i)); }
  function updateSrc(i, k, v) {
    const next = [...value];
    next[i] = { ...next[i], [k]: v };
    onChange(next);
  }

  return (
    <div className={styles.sourcesWrap}>
      {value.map((src, i) => (
        <div key={i} className={styles.sourceRow}>
          <input className={styles.input} value={src.t || ""}
            onChange={e => updateSrc(i, "t", e.target.value)}
            placeholder="Title" style={{flex:2}} />
          <input className={styles.input} value={src.u || ""}
            onChange={e => updateSrc(i, "u", e.target.value)}
            placeholder="URL (optional)" style={{flex:3}} />
          <select className={styles.input} value={src.b || "docs"}
            onChange={e => updateSrc(i, "b", e.target.value)} style={{flex:1}}>
            <option value="docs">docs</option>
            <option value="trail">trail</option>
            <option value="tool">tool</option>
            <option value="ref">ref</option>
            <option value="video">video</option>
          </select>
          <button className={`${styles.iconBtn} ${styles.iconBtnDanger}`}
            onClick={() => removeSrc(i)}>✕</button>
        </div>
      ))}
      <button className={styles.srcAddBtn} onClick={addSrc}>+ Add Source</button>
    </div>
  );
}
