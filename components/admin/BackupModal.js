"use client";
// components/admin/BackupModal.js
// Download everything as one JSON file, or replace everything from such a file.

import { useState } from "react";
import AdminModal   from "./AdminModal";
import styles       from "./BackupModal.module.css";

const MAX_UPLOAD = 4.4 * 1024 * 1024; // Vercel rejects request bodies over 4.5 MB

const summary = (c) => `${c.plans} plans, ${c.phases} phases, ${c.cards} cards`;

async function readError(res) {
  if (res.status === 401) return "Your session has expired — sign in again";
  const json = await res.json().catch(() => null);
  return json?.error || `Server error (${res.status})`;
}

async function downloadBackup(prefix) {
  const res = await fetch("/api/export");
  if (!res.ok) throw new Error(await readError(res));
  const text = await res.text();
  const { counts } = JSON.parse(text); // also proves the file arrived complete

  const href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const a    = document.createElement("a");
  a.href     = href;
  a.download = `${prefix}-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
  return counts;
}

export default function BackupModal({ open, onClose, onRestored, onToast }) {
  const [busy,   setBusy]   = useState("");     // "" | "download" | "restore"
  const [error,  setError]  = useState("");
  const [backup, setBackup] = useState(null);   // { name, text, counts, exportedAt }

  function close() {
    if (busy) return;
    setBackup(null); setError("");
    onClose();
  }

  async function handleDownload() {
    setError(""); setBusy("download");
    try {
      onToast(`Backup saved: ${summary(await downloadBackup("daydeck-backup"))}`);
    } catch (e) {
      setError(`Backup failed: ${e.message}`);
    } finally {
      setBusy("");
    }
  }

  async function handleFile(e) {
    const file = e.target.files?.[0];
    e.target.value = ""; // lets the same file be picked again
    if (!file) return;
    setError(""); setBackup(null);
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (data?.app !== "daydeck" || !data.counts) throw new Error();
      setBackup({ name: file.name, text, counts: data.counts, exportedAt: data.exportedAt });
    } catch {
      setError("That is not a DayDeck backup file");
    }
  }

  async function handleRestore() {
    setError(""); setBusy("restore");
    try {
      // Keep a way back: save what is there now before replacing it
      await downloadBackup("daydeck-before-restore");

      const stream = new Blob([backup.text]).stream().pipeThrough(new CompressionStream("gzip"));
      const body   = await new Response(stream).blob();
      if (body.size > MAX_UPLOAD) throw new Error("this backup is too large to upload");

      const res = await fetch("/api/restore", {
        method: "POST", headers: { "Content-Type": "application/gzip" }, body,
      });
      if (!res.ok) throw new Error(await readError(res));

      const { data } = await res.json();
      await onRestored();
      onToast(`Restored: ${summary(data)}`);
      setBackup(null);
      onClose();
    } catch (e) {
      setError(`Restore failed: ${e.message}`);
    } finally {
      setBusy("");
    }
  }

  return (
    <AdminModal
      open={open}
      title="Backup & Restore"
      onClose={close}
      onConfirm={handleRestore}
      confirmLabel="Replace Everything"
      confirmDanger
      confirmDisabled={!backup}
      loading={!!busy}
      loadingLabel={busy === "restore" ? "Restoring…" : "Backing up…"}
      error={error}
    >
      <div className={styles.block}>
        <div className={styles.heading}>Download a backup</div>
        <p className={styles.text}>Saves every plan, phase and card in one JSON file.</p>
        <button className={styles.btn} onClick={handleDownload} disabled={!!busy}>↓ Download Backup</button>
      </div>

      <div className={styles.block}>
        <div className={styles.heading}>Restore from a backup</div>
        <p className={styles.text}>
          Replaces all current plans, phases and cards. A copy of the current data is downloaded first.
        </p>
        <label className={`${styles.btn} ${busy ? styles.btnOff : ""}`}>
          ↑ Choose Backup File
          <input type="file" accept=".json,application/json" className={styles.file} onChange={handleFile} disabled={!!busy} />
        </label>
        {backup && (
          <p className={styles.chosen}>
            <strong>{backup.name}</strong><br />
            {summary(backup.counts)}
            {backup.exportedAt && <> · saved {new Date(backup.exportedAt).toLocaleString()}</>}
          </p>
        )}
      </div>
    </AdminModal>
  );
}
