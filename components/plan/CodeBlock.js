"use client";
// components/plan/CodeBlock.js
import { useState, useEffect, useRef } from "react";
import styles from "./CodeBlock.module.css";

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers, or a page not served over https
    const area = document.createElement("textarea");
    area.value = text;
    area.style.cssText = "position:fixed;opacity:0";
    document.body.appendChild(area);
    area.select();
    const done = document.execCommand("copy");
    area.remove();
    return done;
  }
}

export default function CodeBlock({ code, lang }) {
  const [html,   setHtml]   = useState(null);
  const [status, setStatus] = useState("Copy");
  const timer = useRef(null);

  useEffect(() => {
    let current = true;
    setHtml(null);
    // Colors are an extra: until they load, or if they can't, the code is still there
    import("./highlight")
      .then(m => { if (current) setHtml(m.highlight(code, lang)); })
      .catch(() => {});
    return () => { current = false; };
  }, [code, lang]);

  useEffect(() => () => clearTimeout(timer.current), []);

  async function handleCopy() {
    setStatus((await copyText(code)) ? "Copied ✓" : "Copy failed");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setStatus("Copy"), 1800);
  }

  return (
    <div className={styles.wrap}>
      <button className={styles.copy} onClick={handleCopy} aria-live="polite">{status}</button>
      <pre className={styles.pre}>
        {html === null
          ? <code>{code}</code>
          // highlight.js escapes the code itself and only adds its own <span>s
          : <code dangerouslySetInnerHTML={{ __html: html }} />}
      </pre>
    </div>
  );
}
