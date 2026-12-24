// hooks/useTheme.js
"use client";
import { useState, useEffect } from "react";

// The inline script in app/layout.js has already put the saved theme on <html>
// before the first paint. This hook reads it for the button and changes it.
export default function useTheme() {
  const [theme, setTheme] = useState("dark");

  useEffect(() => {
    setTheme(document.documentElement.getAttribute("data-theme") || "dark");
  }, []);

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    try { localStorage.setItem("daydeck-theme", next); } catch { /* storage blocked */ }
    setTheme(next);
  }

  return { theme, toggleTheme };
}
