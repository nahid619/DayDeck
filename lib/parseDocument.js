// lib/parseDocument.js
// Reads a Markdown study guide into phases and Flex cards. No AI, no guessing at
// content: every line of a card ends up in one of its sections, word for word.
//
//   ## PHASE 1: Git & GitHub (Days 6–13)     → phase
//   > **Goal:** …   📺 [video](…)            → phase goal and resources
//   ### Day 6 — Why Version Control Exists   → card, badge "Day 6"
//   - [ ] 📖 **Learn:** …                     → section "Learn"
//   **Example:** followed by a ``` block     → section "Example"

const EMOJI       = "(?:\\p{Extended_Pictographic}|\\p{Regional_Indicator}|[\\u{1F3FB}-\\u{1F3FF}\\u200D\\uFE0F\\u20E3])";
const LEAD_EMOJI  = new RegExp(`^(?:${EMOJI}|\\s)+`, "u");
const HAS_LETTER  = /[\p{L}\p{N}]/u;
const HEADING     = /^(#{1,6})\s+(.+?)\s*#*\s*$/;
const FENCE       = /^\s*(```+|~~~+)/;
const RULE        = /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/;
const NUMBERED    = /^(Day|Week|Project|Question|Q|Lesson|Module|Chapter|Step|Task|Problem|Exercise|Topic|Unit|Part|Section|Phase|Lab|Challenge|No\.?)\s*#?\s*(\d+\+?)\s*(?:[—–:.)\-]+\s*|\s+|$)(.*)$/i;
const LINK        = /\[((?:[^[\]]|\[[^[\]]*\])+)\]\(([^)\s]+)\)/g; // the text may contain [brackets]
const LIST_ITEM   = /^(\s*)(?:[-*+•]|\d+[.)])\s+(.*)$/;

const stripEmoji = (s) => s.replace(LEAD_EMOJI, "");
/** Titles and labels are shown as plain text, so drop the Markdown marks */
const plain      = (s) => s.replace(LINK, "$1").replace(/[`*]/g, "").replace(/\s+/g, " ").trim();
const unanchor   = (s) => s.replace(/\[([^\]]+)\]\(#[^)]*\)/g, "$1"); // links inside the document itself
const titleCase  = (s) => (s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s(/&-])\p{L}/gu, m => m.toUpperCase()) : s);

/* ── Split into headings, ignoring "#" lines inside code ── */

function readHeadings(lines) {
  const headings = [];
  let fence = null;
  lines.forEach((line, i) => {
    const f = line.match(FENCE);
    if (f) { fence = fence ? (f[1][0] === fence ? null : fence) : f[1][0]; return; }
    const h = !fence && line.match(HEADING);
    if (h) headings.push({ line: i, level: h[1].length, text: h[2] });
  });
  return headings;
}

const numbered = (text) => {
  const m = stripEmoji(plain(text)).match(NUMBERED);
  return m && { word: m[1], number: m[2], rest: m[3].trim() };
};

/** The heading level whose headings are the cards */
function cardLevel(headings) {
  const count = {};
  for (const h of headings) {
    const n = numbered(h.text);
    if (n) { const k = `${h.level}|${n.word.toLowerCase()}`; count[k] = (count[k] || 0) + 1; }
  }
  const best = Object.entries(count).sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0]))[0];
  if (best && best[1] >= 2) return { level: Number(best[0].split("|")[0]), word: best[0].split("|")[1] };

  // No "Day 1 / Q1" numbering: the level used most often (below the title)
  const levels = {};
  for (const h of headings) levels[h.level] = (levels[h.level] || 0) + 1;
  const common = Object.entries(levels).filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1] || b[0] - a[0])[0];
  return common ? { level: Number(common[0]), word: null } : null;
}

/* ── Sections of one card ── */

const linksIn = (text) => [...text.matchAll(LINK)].map(m => ({ label: plain(stripEmoji(m[1])), url: m[2] }));

function dedent(lines) {
  const used = lines.filter(l => l.trim());
  const min  = Math.min(...used.map(l => l.match(/^\s*/)[0].length));
  return min > 0 && Number.isFinite(min) ? lines.map(l => l.slice(Math.min(min, l.match(/^\s*/)[0].length))) : lines;
}

function trimBlank(lines) {
  let a = 0, b = lines.length;
  while (a < b && !lines[a].trim()) a++;
  while (b > a && !lines[b - 1].trim()) b--;
  return lines.slice(a, b);
}

/** Choose how a section is shown: links, code, list or text */
function buildSection(label, rawLines, first) {
  // `first` is text on the label's own line; the lines under it may be indented
  const rest  = trimBlank(first ? dedent(rawLines) : trimBlank(rawLines).length ? dedent(trimBlank(rawLines)) : []);
  const lines = trimBlank([...(first ? [first] : []), ...rest]);
  if (!lines.length) return null;
  const body = lines.join("\n");

  const fences = lines.filter(l => FENCE.test(l)).length;
  if (fences === 2 && FENCE.test(lines[0]) && FENCE.test(lines[lines.length - 1])) {
    // A named language is kept as a fence, so the card can color it correctly
    if (/^\s*(```+|~~~+)\s*$/.test(lines[0])) return { label, type: "code", content: lines.slice(1, -1).join("\n") };
    return { label, type: "text", content: body };
  }

  if (!fences) {
    const links = linksIn(body);
    if (links.length) {
      const other = body.replace(LINK, "").replace(new RegExp(EMOJI, "gu"), "").replace(/^\s*(?:[-*+•]|\d+[.)])\s/gm, "");
      if (!HAS_LETTER.test(other)) {
        return { label, type: "link", content: links.map(l => `${l.label.replace(/\|/g, "/")} | ${l.url}`).join("\n") };
      }
      // "[Docs](…) · `vimtutor` (built in)" — one row each, nothing dropped
      if (lines.length === 1 && / · /.test(body)) {
        return { label, type: "list", content: body.split(" · ").map(s => stripEmoji(s.trim())).join("\n") };
      }
    }
    // A flat list; nested ones stay Markdown text, which can show the levels
    const items = lines.filter(l => l.trim()).map(l => l.match(LIST_ITEM));
    if (items.length > 1 && items.every(m => m && !m[1])) {
      return { label, type: "list", content: items.map(m => m[2].replace(/^\[[ xX]\]\s+/, "")).join("\n") };
    }
  }
  return { label, type: "text", content: body };
}

const CHECK_ITEM = new RegExp(`^[-*+]\\s+(\\[[ xX]\\]\\s+)?((?:${EMOJI}|\\s)*)(.*)$`, "u");
const BOLD_LABEL = /^\*\*([^*]+?)\*\*(:?)\s*(.*)$/;

/** If this line starts a new section, return its label and the text after it */
function sectionStart(line) {
  let text = line;
  let marker = "";
  const item = line.match(CHECK_ITEM);
  if (item) {
    // "- **Base case:** …" is ordinary content; "- [ ] 📖 **Learn:** …" is a section
    if (!item[1] && !item[2].trim()) return null;
    marker = item[2].trim();
    text   = item[3];
  } else {
    marker = line.match(LEAD_EMOJI)?.[0].trim() || "";
    if (/^\s/.test(line)) return null;
    text = stripEmoji(line);
  }

  const bold = text.match(BOLD_LABEL);
  if (bold) {
    const [, inner, after, rest] = bold;
    if (/:\s*$/.test(inner) || after) return { label: plain(inner.replace(/:\s*$/, "")), first: rest };
    const split = inner.match(/^([^:`]{2,40}):\s+(.+)$/);         // **New concept: loops**
    if (split && !rest) return { label: plain(split[1]), first: split[2], closed: true };
    if (item) return { label: plain(inner), first: rest };
    return null;
  }
  if (marker && linksIn(text).length && /^\s*\[/.test(text)) return { label: marker.includes("📺") ? "Videos" : "Resources", first: text };
  if (item && marker) return { label: marker.includes("📚") ? "Resources" : "Notes", first: text };
  return null;
}

function parseCard(lines) {
  const sections = [];
  let current = { label: "Overview", first: "", lines: [] };
  let fence = null;
  const close = () => {
    const s = buildSection(current.label, current.lines, current.first);
    if (s) sections.push(s);
  };
  const start = (label, first = "", closed = false) => { close(); current = { label, first, lines: [], closed }; };

  for (const raw of lines) {
    const f = raw.match(FENCE);
    if (fence || f) {
      if (f) fence = fence ? (f[1][0] === fence ? null : fence) : f[1][0];
      if (current.closed) start("Overview");
      current.lines.push(raw);
      continue;
    }
    if (RULE.test(raw)) continue;
    const line = unanchor(raw);

    // "> **Why √n?** …" and other remarks become sections of their own
    const quote = line.match(/^>\s?(.*)$/);
    if (quote) {
      const q = quote[1];
      const named = q.match(/^\*\*([^*]+?):?\*\*:?\s*(.*)$/) || q.match(/^([A-Z][\p{L}-]*(?: [\p{L}-]+){0,3}):\s+(.+)$/u);
      if (named) start(plain(named[1]).replace(/\.$/, ""), named[2]);
      else if (!current.quote) start("Note", q);
      else current.lines.push(q);
      current.quote = true;
      continue;
    }
    if (current.quote) { if (!line.trim()) continue; start("Overview"); }

    const next = sectionStart(line);
    if (next) { start(next.label, next.first, next.closed); continue; }
    if (current.closed && line.trim()) start("Overview");
    current.lines.push(line);
  }
  close();
  return sections;
}

/* ── Phases ── */

function parsePhaseHeading(text) {
  let title = stripEmoji(plain(text));
  let meta  = "";
  const range = title.match(/^(.*?)\s*\(([^()]*\d[^()]*)\)$/) || title.match(/^(.*?)\s+[—–-]\s+(\p{L}+\s+\d+\s*[–-]\s*\d+\+?)$/u);
  if (range) { title = range[1]; meta = range[2]; }

  const n = title.match(NUMBERED);
  if (!n) return { word: "", number: "", label: titleCase(title), title: "", meta };
  const word = n[1][0].toUpperCase() + n[1].slice(1).toLowerCase();
  const name = titleCase(n[3].trim());
  // "Section 3: Strings" reads best as "Strings"; "Phase 3: Strings" as "Phase 3"
  const byName = /^(section|part)$/i.test(word) && name;
  return { word, number: n[2], label: byName ? name : `${word} ${n[2]}`, title: name, meta };
}

function parsePhaseIntro(lines) {
  const goal = [];
  const resources = [];
  for (const raw of lines) {
    const line = unanchor(raw).trim();
    if (!line || RULE.test(line)) continue;
    const links = linksIn(line);
    if (links.length && new RegExp(`^${EMOJI}`, "u").test(line)) {
      resources.push(...links.map(l => ({ t: l.label, u: l.url })));
      // "(watch it once, at 1.25x)" — advice next to the link
      const advice = stripEmoji(line).replace(LINK, "").replace(/\*\*[^*]*\*\*/g, "").replace(/^[\s·—–-]+|[\s·]+$/g, "");
      if (HAS_LETTER.test(advice)) goal.push(`Video: ${advice}`);
    }
    else goal.push(line.replace(/^>\s?/, "").replace(/^\*\*Goal:\*\*\s*/i, "").replace(/^\*([^*]+)\*$/, "$1"));
  }
  return { goal: goal.join(" ").trim(), resources };
}

/* ── The whole document ── */

export function parseDocument(text) {
  const lines    = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split("\n");
  const headings = readHeadings(lines);
  const found    = cardLevel(headings);
  if (!found) return { title: "", phases: [], extras: [], warnings: [] };

  const isCard = (h) => h.level === found.level && (!found.word || numbered(h.text)?.word.toLowerCase() === found.word);
  const endOf  = (i, level) => (headings.slice(i + 1).find(h => h.level <= level) || { line: lines.length }).line;

  const title  = plain(stripEmoji(headings.find(h => h.level < found.level && h.level === 1)?.text || ""));
  const phases = [];
  const extras = [];
  let phase = null;

  headings.forEach((h, i) => {
    if (isCard(h)) {
      if (!phase) phases.push(phase = { word: "", number: "", label: "Cards", title: "", meta: "", goal: "", resources: [], cards: [] });
      const n = found.word && numbered(h.text);
      phase.cards.push({
        badge: n ? (/^q$/i.test(n.word) ? `Q${n.number}` : `${n.word[0].toUpperCase()}${n.word.slice(1).toLowerCase()} ${n.number}`) : "",
        // Keep emoji inside the title; only a decoration before "Day 6" is dropped
        title: (n && n.rest) || plain(h.text),
        sections: parseCard(lines.slice(h.line + 1, endOf(i, h.level))),
      });
      return;
    }
    if (h.level > found.level) return; // sub-heading inside a card or an extra
    const end   = endOf(i, h.level);
    const hasCards = headings.some(c => isCard(c) && c.line > h.line && c.line < end);
    const introEnd = (headings[i + 1] || { line: lines.length }).line;
    if (h.level === found.level - 1 && hasCards) {
      phases.push(phase = { ...parsePhaseHeading(h.text), ...parsePhaseIntro(lines.slice(h.line + 1, introEnd)), cards: [] });
    } else {
      if (/^table of contents$/i.test(plain(stripEmoji(h.text)))) return;
      if (extras.some(x => h.line < x.end)) return; // already inside the extra above
      const until = hasCards || h.level === 1 ? introEnd : end;
      const body  = trimBlank(lines.slice(h.line + 1, until).filter(l => !RULE.test(l)).map(unanchor));
      if (!body.length) return;
      const name = h.level === 1 ? "About this guide" : titleCase(plain(stripEmoji(h.text)));
      extras.push({ end: until, badge: "", title: name, sections: [{ label: "Overview", type: "text", content: body.join("\n") }] });
    }
  });

  return {
    title,
    phases: phases.filter(p => p.cards.length),
    extras: extras.map(({ end, ...card }) => card),
    warnings: numberingWarnings(phases.flatMap(p => p.cards)),
  };
}

/** "Q53" followed by "Q55" is probably a mistake in the document */
function numberingWarnings(cards) {
  const out = [];
  let last = null;
  for (const { badge } of cards) {
    const m = badge.match(/^(\D+)(\d+)/);
    if (!m) continue;
    const n = Number(m[2]);
    if (last !== null && n > last + 1) out.push(n === last + 2 ? `${m[1]}${last + 1} is missing from the document` : `${m[1]}${last + 1} to ${m[1]}${n - 1} are missing from the document`);
    if (last !== null && n <= last) out.push(`${badge} comes after ${m[1]}${last} in the document`);
    last = n;
  }
  return out;
}
