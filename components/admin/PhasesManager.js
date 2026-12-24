"use client";
// components/admin/PhasesManager.js
// Issues fixed: #13 hover-only delete, #14 error in delete modal, #20 drag-to-reorder.

import { useState, useEffect, useRef } from "react";
import useFetch    from "@/hooks/useFetch";
import useMutation from "@/hooks/useMutation";
import { autoPhaseId } from "@/lib/phaseId";
import { CARD_TYPES }  from "@/lib/cardSchema";
import AdminModal  from "./AdminModal";
import ImportModal from "./ImportModal";
import styles      from "./PhasesManager.module.css";

const BLANK = { phaseId:"", label:"", title:"", meta:"", weekGoal:"", resources:[] };

export default function PhasesManager({ plan, selectedPhase, onSelectPhase, onCountsChanged, onImported, onToast }) {
  const { data: phases, loading, refetch } = useFetch(`/api/phases?planSlug=${plan.slug}`);
  const { mutate, loading: saving, lastError } = useMutation();
  const [modal,       setModal]       = useState(null);
  const [formData,    setFormData]    = useState(BLANK);
  const [error,       setError]       = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [isDirty,     setIsDirty]     = useState(false);
  const [importing,   setImporting]   = useState(false);

  // Drag-to-reorder state (#20)
  const dragIdx   = useRef(null);
  const [dragOver, setDragOver] = useState(null);

  useEffect(() => { setModal(null); setImporting(false); }, [plan.slug]);

  const set = (k, v) => { setFormData(p => ({ ...p, [k]: v })); setIsDirty(true); };

  // Drop blank {t:"",u:""} placeholder rows before persisting
  function cleanResources(resources) {
    return (Array.isArray(resources) ? resources : [])
      .map(r => ({ t: (r.t || "").trim(), u: (r.u || "").trim() }))
      .filter(r => r.t || r.u);
  }

  /* ── Drag (#20) ── */
  function onDragStart(i) { dragIdx.current = i; }
  function onDragEnter(i) { setDragOver(i); }
  function onDragEnd()    { setDragOver(null); dragIdx.current = null; }

  async function onDrop(dropIdx) {
    setDragOver(null);
    const fromIdx = dragIdx.current;
    if (fromIdx === null || fromIdx === dropIdx || !phases) return;
    const reordered = [...phases];
    const [moved]   = reordered.splice(fromIdx, 1);
    reordered.splice(dropIdx, 0, moved);
    const results = await Promise.all(
      reordered.map((p, i) =>
        mutate(`/api/phases/${p._id}`, "PUT", { order: i + 1 })
      )
    );
    refetch();
    if (results.some(r => !r)) { onToast("Phase order was not fully saved — try again", "error"); return; }
    onToast("Phase order updated");
  }

  /* ── Add ── */
  function openAdd() {
    setFormData({ ...BLANK, planSlug: plan.slug, planId: plan._id });
    setError(""); setIsDirty(false); setModal("add");
  }
  async function handleAdd() {
    setError("");
    if (!formData.phaseId || !formData.label) { setError("Phase ID and label are required"); return; }
    const created = await mutate("/api/phases", "POST", {
      ...formData,
      planSlug: plan.slug,
      planId: plan._id,
      resources: cleanResources(formData.resources),
    });
    if (!created) { setError(lastError.current || "Failed to create phase"); return; }
    refetch(); setModal(null);
    onToast(`Phase "${created.label}" created`);
  }

  /* ── Edit ── */
  function openEdit(phase, e) {
    e.stopPropagation();
    setFormData({ ...phase }); setError(""); setIsDirty(false); setModal("edit");
  }
  async function handleEdit() {
    setError("");
    const updated = await mutate(`/api/phases/${formData._id}`, "PUT", {
      ...formData,
      resources: cleanResources(formData.resources),
    });
    if (!updated) { setError(lastError.current || "Failed to update phase"); return; }
    refetch();
    if (selectedPhase?._id === updated._id) onSelectPhase(updated);
    setModal(null);
    onToast(`Phase "${updated.label}" updated`);
  }

  /* ── Delete ── */
  function openDelete(phase, e) {
    e.stopPropagation();
    setFormData(phase); setDeleteError(""); setModal("delete");
  }
  async function handleDelete() {
    setDeleteError("");
    const res = await mutate(`/api/phases/${formData._id}`, "DELETE");
    if (!res) { setDeleteError(lastError.current || "Failed to delete phase — try again"); return; }
    refetch(); onCountsChanged();
    if (selectedPhase?._id === formData._id) onSelectPhase(null);
    setModal(null);
    onToast(`Phase "${formData.label}" deleted`, "error");
  }

  function handleLabelChange(val) {
    const isNew = modal === "add"; // cards point at phaseId, so never change it on edit
    setFormData(p => ({
      ...p,
      label: val,
      // Follow the label until the admin types their own ID
      phaseId: isNew && p.phaseId === autoPhaseId(p.label, phases) ? autoPhaseId(val, phases) : p.phaseId,
    }));
    setIsDirty(true);
  }

  return (
    <div className={styles.wrap}>
      <div className={styles.panelHdr}>
        <div className={styles.hdrLeft}>
          <span className={styles.planEmoji}>{plan.emoji}</span>
          <span className={styles.panelTitle}>{plan.title}</span>
        </div>
        {plan.cardType === CARD_TYPES.FLEX && (
          <button className={styles.importBtn} onClick={() => setImporting(true)} title="Create phases and cards from a document">↑ Import</button>
        )}
        <button className={styles.addBtn} onClick={openAdd}>+ Phase</button>
      </div>

      {importing && (
        <ImportModal
          plan={plan}
          onClose={() => setImporting(false)}
          onImported={({ phases: p, cards: c, updated }) => {
            setImporting(false);
            refetch(); onCountsChanged(); onImported();
            onToast(`Imported: ${c} new cards, ${p} new phases, ${updated} cards updated`);
          }}
        />
      )}

      <div className={styles.subHint}>
        {plan.cardType === "day-plan"  && "Phases = Weeks / Modules · drag to reorder"}
        {plan.cardType === "stories"   && "Phases = Parts / Sections · drag to reorder"}
        {plan.cardType === "reference" && "Phases = Chapters / Modules · drag to reorder"}
        {plan.cardType === "flex"      && "Phases = Groups / Sets of cards · drag to reorder"}
      </div>

      <div className={styles.list}>
        {loading && <div className={styles.loading}>Loading…</div>}
        {!loading && (!phases || phases.length === 0) && (
          <div className={styles.empty}>No phases yet. Add the first one!</div>
        )}
        {(phases || []).map((phase, i) => (
          <div
            key={phase._id}
            className={`${styles.phaseItem} ${selectedPhase?._id === phase._id ? styles.phaseActive : ""} ${dragOver === i ? styles.dragOver : ""}`}
            onClick={() => onSelectPhase(phase)}
            draggable
            onDragStart={() => onDragStart(i)}
            onDragEnter={() => onDragEnter(i)}
            onDragOver={e => e.preventDefault()}
            onDragEnd={onDragEnd}
            onDrop={() => onDrop(i)}
          >
            <span className={styles.dragHandle}>⠿</span>
            <div className={styles.phaseLeft}>
              <span className={styles.phaseId}>{phase.phaseId}</span>
              <div className={styles.phaseInfo}>
                <span className={styles.phaseLabel}>{phase.label}</span>
                {phase.title && <span className={styles.phaseTitle}>{phase.title}</span>}
              </div>
            </div>
            <div className={styles.phaseActions}>
              <button className={styles.iconBtn} onClick={e => openEdit(phase, e)} title="Edit">✎</button>
              <button className={`${styles.iconBtn} ${styles.iconBtnDanger}`} onClick={e => openDelete(phase, e)} title="Delete">✕</button>
            </div>
          </div>
        ))}
      </div>

      <AdminModal
        open={modal === "add" || modal === "edit"}
        title={modal === "add" ? `Add Phase to ${plan.title}` : "Edit Phase"}
        onClose={() => setModal(null)}
        onConfirm={modal === "add" ? handleAdd : handleEdit}
        confirmLabel={modal === "add" ? "Create Phase" : "Save Changes"}
        loading={saving} error={error} isDirty={isDirty}
      >
        <div className={styles.form}>
          <Field label="Label *" hint="Shown in sidebar e.g. Week 1, S1, Module 1">
            <input className={styles.input} value={formData.label}
              onChange={e => handleLabelChange(e.target.value)} placeholder="Week 1" />
          </Field>
          <Field label="Phase ID *" hint="Short internal key e.g. w1, s1, m1">
            <input className={styles.input} value={formData.phaseId}
              onChange={e => set("phaseId", e.target.value)} placeholder="w1"
              disabled={modal === "edit"} style={modal === "edit" ? {opacity:.5} : {}} />
          </Field>
          <Field label="Title" hint="Longer title e.g. Foundations">
            <input className={styles.input} value={formData.title || ""}
              onChange={e => set("title", e.target.value)} placeholder="Foundations" />
          </Field>
          <Field label="Meta" hint="e.g. Days 1–5, 5 Lessons">
            <input className={styles.input} value={formData.meta || ""}
              onChange={e => set("meta", e.target.value)} placeholder="Days 1–7" />
          </Field>
          <Field label="Week Goal" hint="One-line goal shown in the plan">
            <input className={styles.input} value={formData.weekGoal || ""}
              onChange={e => set("weekGoal", e.target.value)}
              placeholder="Set up your dev environment" />
          </Field>
          <Field label="Related Resources" hint="Links shown alongside the goal — docs, YouTube, etc.">
            <PhaseResourcesInput
              value={Array.isArray(formData.resources) ? formData.resources : []}
              onChange={v => set("resources", v)}
            />
          </Field>
        </div>
      </AdminModal>

      {/* Delete — now shows error (#14) */}
      <AdminModal
        open={modal === "delete"}
        title="Delete Phase"
        onClose={() => setModal(null)}
        onConfirm={handleDelete}
        confirmLabel="Yes, Delete Phase"
        confirmDanger loading={saving}
        error={deleteError}
      >
        <p className={styles.deleteWarning}>
          Delete <strong>{formData.label}</strong>? All cards in this phase will also be permanently deleted.
        </p>
      </AdminModal>
    </div>
  );
}

function Field({ label, hint, children }) {
  return (
    <div className={styles.fieldRow}>
      <label className={styles.fieldLabel}>
        {label}{hint && <span className={styles.fieldHint}> — {hint}</span>}
      </label>
      {children}
    </div>
  );
}

/* ── Related resources input — dynamic array of {t, u} link rows.
   Same {t: displayText, u: url} shape as card sources, so the viewer's
   existing SourceItem renderer works for phase resources unchanged. ── */
function PhaseResourcesInput({ value, onChange }) {
  const BLANK_RES = { t: "", u: "" };
  const rows = value.length ? value : [{ ...BLANK_RES }];

  function addRow()     { onChange([...rows, { ...BLANK_RES }]); }
  function removeRow(i) { onChange(rows.filter((_, idx) => idx !== i)); }
  function updateRow(i, k, v) {
    const next = rows.map((r, idx) => idx === i ? { ...r, [k]: v } : r);
    onChange(next);
  }

  return (
    <div className={styles.sourcesWrap}>
      {rows.map((row, i) => (
        <div key={i} className={styles.sourceRow}>
          <input className={styles.input} value={row.t || ""}
            onChange={e => updateRow(i, "t", e.target.value)}
            placeholder="Display text (e.g. React Docs, YouTube tutorial)" style={{flex:2}} />
          <input className={styles.input} value={row.u || ""}
            onChange={e => updateRow(i, "u", e.target.value)}
            placeholder="https://example.com" style={{flex:3}} />
          <button className={`${styles.iconBtn} ${styles.iconBtnDanger}`}
            onClick={() => removeRow(i)} title="Remove link">✕</button>
        </div>
      ))}
      <button className={styles.srcAddBtn} onClick={addRow}>+ Add Link</button>
    </div>
  );
}
