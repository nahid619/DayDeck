"use client";
// components/plan/Markdown.js
// Light Markdown for card text. It builds React elements, never HTML, so nothing
// typed into a card can run as code. Plain text without Markdown looks as before:
// line breaks are kept, and code such as x**2 or {**a, **b} is left alone.
//
// Supported: **bold**, *italic*, `code`, [text](link), bare links, # headings,
// - and 1. lists, > quotes, > [!NOTE] callouts, | tables |, --- and ``` fences.

import { safeUrl } from "@/lib/safeUrl";
import CodeBlock   from "./CodeBlock";
import styles      from "./Markdown.module.css";

/* ── Inline ── */

const INLINE = new RegExp([
  "`([^`\\n]+)`",
  "\\*\\*([^\\s*,;.)\\]}=](?:[^*\\n]*[^\\s*])?)\\*\\*(?![\\p{L}\\p{N}*])",
  "\\*([\\p{L}\\p{N}\"'`(\\[](?:[^*\\n]*[^\\s*])?)\\*(?![\\p{L}\\p{N}*])",
  "\\[((?:[^[\\]\\n]|\\[[^[\\]\\n]*\\])+)\\]\\(([^)\\s]+)\\)",
  "(https?:\\/\\/[^\\s<>\"'`)\\]]+)",
].join("|"), "gu");

const External = ({ href, children }) => (
  <a className={styles.link} href={href} target="_blank" rel="noopener noreferrer">{children}</a>
);

export function Inline({ text }) {
  if (typeof text !== "string") return text ?? null;
  const out = [];
  let from = 0;
  let m;
  const re = new RegExp(INLINE);

  while ((m = re.exec(text))) {
    const [whole, code, bold, italic, label, target, bare] = m;
    let node = null;
    let used = whole.length;
    // f(x)**2, {**a} and arr[i](x) are code, not formatting
    const glued = m.index > 0 && /[\p{L}\p{N}*{)\]]/u.test(text[m.index - 1]);

    if (code) node = <code className={styles.code}>{code}</code>;
    else if (bold && !glued)   node = <strong><Inline text={bold} /></strong>;
    else if (italic && !glued) node = <em><Inline text={italic} /></em>;
    else if (label && !glued) {
      const href = safeUrl(target);
      if (href) node = <External href={href}>{label}</External>;
    }
    else if (bare) {
      const url  = bare.replace(/[.,;:!?]+$/, "");
      const href = safeUrl(url);
      if (href) { node = <External href={href}>{url}</External>; used = url.length; }
    }

    if (!node) { re.lastIndex = m.index + (bold ? 2 : 1); continue; }
    if (m.index > from) out.push(text.slice(from, m.index));
    out.push(<span key={m.index}>{node}</span>);
    from = re.lastIndex = m.index + used;
  }

  if (!out.length) return text;
  if (from < text.length) out.push(text.slice(from));
  return out;
}

/* ── Blocks ── */

const FENCE   = /^\s*```\s*([\w+#-]*)\s*$/;
const HEADING = /^(#{1,4})\s+(.+)$/;
const ITEM    = /^(\s*)([-*•]|\d+[.)])\s+(.+)$/;
const QUOTE   = /^>\s?(.*)$/;
const RULE    = /^\s*-{3,}\s*$/;
const ROW     = /^\s*\|(.+)\|\s*$/;
const DIVIDER = /^\s*\|(\s*:?-+:?\s*\|)+\s*$/;
const CALLOUT = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*(.*)$/i;

const cells = (line) => line.match(ROW)[1].split("|").map(c => c.trim());

function parse(text) {
  const lines  = text.replace(/\r\n?/g, "\n").split("\n");
  const blocks = [];
  let para = [];
  const flush = () => {
    const body = para.join("\n").replace(/^\n+|\s+$/g, "");
    if (body.trim()) blocks.push({ type: "p", body });
    para = [];
  };
  const add = (block) => { flush(); blocks.push(block); };
  const takeWhile = (i, re) => {
    const start = i;
    while (i < lines.length && re.test(lines[i])) i++;
    return lines.slice(start, i);
  };

  for (let i = 0; i < lines.length;) {
    const line = lines[i];
    let m;
    if ((m = line.match(FENCE))) {
      const end = lines.findIndex((l, j) => j > i && /^\s*```\s*$/.test(l));
      if (end > 0) {
        add({ type: "code", lang: m[1], body: lines.slice(i + 1, end).join("\n") });
        i = end + 1;
        continue;
      }
    }
    if (ROW.test(line) && DIVIDER.test(lines[i + 1] || "")) {
      const rows = takeWhile(i, ROW);
      add({ type: "table", head: cells(rows[0]), rows: rows.slice(2).map(cells) });
      i += rows.length;
    } else if ((m = line.match(HEADING))) {
      add({ type: "h", body: m[2] });
      i++;
    } else if (RULE.test(line)) {
      add({ type: "hr" });
      i++;
    } else if (ITEM.test(line)) {
      const items = takeWhile(i, ITEM);
      add({ type: "list", items: items.map(l => {
        const [, indent, mark, body] = l.match(ITEM);
        return { depth: Math.min(3, Math.floor(indent.replace(/\t/g, "  ").length / 2)), mark: /\d/.test(mark) ? mark : "•", body };
      }) });
      i += items.length;
    } else if (QUOTE.test(line)) {
      const quoted = takeWhile(i, QUOTE).map(l => l.match(QUOTE)[1]);
      i += quoted.length;
      const kind = quoted[0].match(CALLOUT);
      add({
        type: "quote",
        kind: kind?.[1].toLowerCase(),
        body: (kind ? [kind[2], ...quoted.slice(1)] : quoted).join("\n").trim(),
      });
    } else {
      para.push(line);
      i++;
    }
  }
  flush();
  return blocks;
}

function Block({ block }) {
  switch (block.type) {
    case "code": return <CodeBlock code={block.body} lang={block.lang} />;
    case "h":    return <div className={styles.heading} role="heading" aria-level={3}><Inline text={block.body} /></div>;
    case "hr":   return <hr className={styles.rule} />;
    case "list": return (
      <ul className={styles.list}>
        {block.items.map((it, i) => (
          <li key={i} style={{ marginLeft: `${it.depth * 18}px` }}>
            <span className={styles.mark}>{it.mark}</span>
            <span><Inline text={it.body} /></span>
          </li>
        ))}
      </ul>
    );
    case "quote": return (
      <blockquote className={`${styles.quote} ${block.kind ? styles[block.kind] : ""}`}>
        {block.kind && <div className={styles.kind}>{block.kind}</div>}
        <Inline text={block.body} />
      </blockquote>
    );
    case "table": return (
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead><tr>{block.head.map((c, i) => <th key={i}><Inline text={c} /></th>)}</tr></thead>
          <tbody>
            {block.rows.map((r, i) => (
              <tr key={i}>{block.head.map((_, j) => <td key={j}><Inline text={r[j] || ""} /></td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
    );
    default: return <div className={styles.para}><Inline text={block.body} /></div>;
  }
}

export default function Markdown({ text }) {
  if (typeof text !== "string") return text === null || text === undefined ? null : String(text);
  const blocks = parse(text);
  // Only plain lines: print the text exactly as it was typed
  if (blocks.every(b => b.type === "p") && blocks.length <= 1) return <Inline text={text} />;
  return <div className={styles.md}>{blocks.map((b, i) => <Block key={i} block={b} />)}</div>;
}
