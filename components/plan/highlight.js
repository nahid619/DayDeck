// components/plan/highlight.js
// Loaded only when a card with code is opened (see CodeBlock.js).

import hljs       from "highlight.js/lib/core";
import bash       from "highlight.js/lib/languages/bash";
import css        from "highlight.js/lib/languages/css";
import java       from "highlight.js/lib/languages/java";
import javascript from "highlight.js/lib/languages/javascript";
import json       from "highlight.js/lib/languages/json";
import python     from "highlight.js/lib/languages/python";
import sql        from "highlight.js/lib/languages/sql";
import xml        from "highlight.js/lib/languages/xml";
import yaml       from "highlight.js/lib/languages/yaml";

const LANGUAGES = { bash, css, java, javascript, json, python, sql, xml, yaml };
for (const [name, def] of Object.entries(LANGUAGES)) hljs.registerLanguage(name, def);
hljs.registerAliases(["apex"], { languageName: "java" });
hljs.registerAliases(["soql", "sosl"], { languageName: "sql" });
hljs.registerAliases(["lwc"], { languageName: "xml" });

/**
 * Returns escaped HTML with color classes, or null to leave the text plain.
 * Without a known language it guesses, and only trusts a confident guess —
 * "Input: 7 / Output: 7 is Odd" is not code.
 */
export function highlight(code, lang) {
  if (lang && hljs.getLanguage(lang)) return hljs.highlight(code, { language: lang }).value;
  if (/^\s*(input|output)\s*:/im.test(code)) return null;
  const guess = hljs.highlightAuto(code, ["bash", "css", "java", "javascript", "json", "python", "sql", "xml"]);
  return guess.relevance >= 5 ? guess.value : null;
}
