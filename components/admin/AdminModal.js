"use client";
// components/admin/AdminModal.js
// Issues fixed: #15 Escape key closes, #17 unsaved-changes guard.

import { useEffect, useRef } from "react";
import styles from "./AdminModal.module.css";

export default function AdminModal({
  open, title, children,
  onClose, onConfirm, confirmLabel = "Save",
  confirmDanger = false, loading = false, error = "",
  confirmDisabled = false, loadingLabel = "Saving…",
  isDirty = false,   // caller sets true when form has unsaved changes
}) {
  const confirmRef = useRef(null);
  const pressedBackdrop = useRef(false);

  // Escape key closes (#15)
  useEffect(() => {
    if (!open) return;
    function onKey(e) {
      if (e.key === "Escape") handleClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, isDirty]); // eslint-disable-line

  // Trap focus on confirm button when modal opens
  useEffect(() => {
    if (open && confirmRef.current) confirmRef.current.focus();
  }, [open]);

  function handleClose() {
    if (isDirty && !window.confirm("You have unsaved changes. Discard them?")) return;
    onClose();
  }

  if (!open) return null;

  return (
    // Close only when the press STARTED on the backdrop. Selecting text and
    // releasing outside the form also fires a click here, and must not close it.
    <div
      className={styles.backdrop}
      onMouseDown={e => { pressedBackdrop.current = e.target === e.currentTarget; }}
      onClick={e => { if (e.target === e.currentTarget && pressedBackdrop.current) handleClose(); }}
    >
      <div className={styles.modal} role="dialog" aria-modal="true">
        <div className={styles.hdr}>
          <h2 className={styles.title}>{title}</h2>
          <button className={styles.closeBtn} onClick={handleClose} aria-label="Close">✕</button>
        </div>

        <div className={styles.body}>{children}</div>

        {error && <p className={styles.error}>{error}</p>}

        <div className={styles.footer}>
          <button className={styles.cancelBtn} onClick={handleClose} disabled={loading}>
            Cancel
          </button>
          <button
            ref={confirmRef}
            className={`${styles.confirmBtn} ${confirmDanger ? styles.confirmDanger : ""}`}
            onClick={onConfirm}
            disabled={loading || confirmDisabled}
          >
            {loading ? loadingLabel : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
