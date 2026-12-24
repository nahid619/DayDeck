// lib/safeUrl.js
// Turns whatever was typed into a link field into something safe to put in href.
// Returns null when it is not a usable link — render plain text in that case.

const ALLOWED = ["http:", "https:", "mailto:"];

export function safeUrl(raw) {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (!value) return null;

  // Links to a page on this site, e.g. /plan/python
  if (/^\/(?![/\\])/.test(value)) return value;

  const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(value) && !/^[^/:]+:\d+(\/|$)/.test(value);
  const candidate = hasScheme ? value : `https://${value.replace(/^\/\//, "")}`;

  let url;
  try { url = new URL(candidate); } catch { return null; }

  if (!ALLOWED.includes(url.protocol)) return null;
  // "docs.python.org" is a link; a plain word such as "Chapter3" is not
  if (!hasScheme && !url.hostname.includes(".") && url.hostname !== "localhost") return null;
  return url.href;
}
