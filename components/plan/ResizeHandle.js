"use client";
// components/plan/ResizeHandle.js
// The line between two columns. Drag it, use the arrow keys, or double-click to
// go back to the normal width.

import { useRef } from "react";
import styles     from "./ResizeHandle.module.css";

const KEY_STEP = 24;

/**
 * side     – the panel being resized is on the "left" or "right"
 * name     – CSS variable on the plan body that holds the width
 * min, max – pixels, and a share of the whole page (0–1)
 * onChange – called with the new width in pixels, or null for the normal width
 */
export default function ResizeHandle({ side, name, label, min, max, onChange }) {
  const width = useRef(null); // set while dragging, once the mouse has moved

  const bodyOf = (handle) => handle.closest("[data-plan-body]");

  function widthAt(handle, x) {
    const area = bodyOf(handle).getBoundingClientRect();
    const raw  = side === "left" ? x - area.left : area.right - x;
    return Math.round(Math.min(area.width * max, Math.max(min, raw)));
  }

  // While dragging, only the CSS variable changes. Rendering the whole plan again
  // for every pixel would make it stutter.
  function start(e) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.dataset.startX = e.clientX;
    width.current = null;
    bodyOf(e.currentTarget).dataset.resizing = "";
  }

  function move(e) {
    const handle = e.currentTarget;
    if (!("resizing" in bodyOf(handle).dataset)) return;
    if (width.current === null && Math.abs(e.clientX - handle.dataset.startX) < 3) return;
    width.current = widthAt(handle, e.clientX);
    bodyOf(handle).style.setProperty(name, `${width.current}px`);
  }

  function end(e) {
    delete bodyOf(e.currentTarget).dataset.resizing;
    if (width.current !== null) onChange(width.current);
    width.current = null;
  }

  function onKeyDown(e) {
    const dir = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!dir) return;
    e.preventDefault();
    const box = e.currentTarget.getBoundingClientRect();
    onChange(widthAt(e.currentTarget, box.left + dir * KEY_STEP));
  }

  return (
    <div
      className={`${styles.handle} ${styles[side]}`}
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      title="Drag to resize. Double-click to reset."
      tabIndex={0}
      onPointerDown={start}
      onPointerMove={move}
      onLostPointerCapture={end}
      onDoubleClick={() => onChange(null)}
      onKeyDown={onKeyDown}
    />
  );
}
