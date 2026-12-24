"use client";
// hooks/usePanels.js
// Which side panels are open and how wide they are. Remembered in this browser.

import { useLayoutEffect, useState } from "react";

const KEY = "daydeck-panels";

// Widths are null until the visitor drags one: then the design's own width applies
const DEFAULTS = { leftOpen: true, rightOpen: true, left: null, right: null, code: null };

let current = null; // kept between plans, so a new page starts out right

function read() {
  const panels = { ...DEFAULTS };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY)) || {};
    for (const key of ["leftOpen", "rightOpen"]) if (typeof saved[key] === "boolean") panels[key] = saved[key];
    for (const key of ["left", "right", "code"]) if (saved[key] > 0) panels[key] = Number(saved[key]);
  } catch { /* storage blocked or damaged */ }
  return panels;
}

export default function usePanels() {
  const [panels, setPanels] = useState(current || DEFAULTS);

  // Not during the first render: the server does not know these settings
  useLayoutEffect(() => {
    current ??= read();
    setPanels(current);
  }, []);

  function change(changes) {
    current = { ...current, ...changes };
    setPanels(current);
    try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* storage blocked */ }
  }

  return [panels, change];
}
