import type { TextRun } from "../nda/types";
import type { DocumentTerms, TermsBlock } from "./types";

// Inline markup in the Common Paper templates: **bold**, section titles
// (<span class="header_2|header_3">), defined terms (<span class="..._link">),
// <https://...> and [text](url).
const INLINE =
  /\*\*(.+?)\*\*|<span class="header_\d"[^>]*>(.+?)<\/span>|<span class="\w+_link"[^>]*>(.+?)<\/span>|<(https?:\/\/[^>\s]+)>|\[(.+?)\]\((.+?)\)/g;
// Anchors such as <span id="8.17"></span> or <span id="5.3.a">if</span> are unwrapped to their text.
const ANCHOR = /<span id="[^"]*">(.*?)<\/span>/g;
const ITEM = /^( *)(\w+)\.\s+(.*)$/;

/** Splits template text into styled runs. */
export function parseRuns(text: string): TextRun[] {
  const line = text.replace(ANCHOR, "$1");
  const runs: TextRun[] = [];
  let last = 0;
  for (const match of line.matchAll(INLINE)) {
    if (match.index > last) runs.push({ text: line.slice(last, match.index) });
    const [, bold, title, term, url, linkText, href] = match;
    // Bold passages can contain defined terms, so their text is parsed too.
    if (bold !== undefined) runs.push(...parseRuns(bold).map((run) => ({ ...run, bold: true })));
    else if (title !== undefined) runs.push({ text: title, bold: true });
    else if (term !== undefined) runs.push({ text: term, coverPageTerm: true });
    else if (url !== undefined) runs.push({ text: url, href: url });
    else runs.push({ text: linkText, href });
    last = match.index + match[0].length;
  }
  if (last < line.length) runs.push({ text: line.slice(last) });
  return runs;
}

/**
 * Parses a Common Paper standard terms template: a "# Title" line, then a
 * numbered list nested by four-space indents. Top-level items are numbered
 * "1.", second-level "1.2", and deeper items keep their letter or numeral.
 */
export function parseTemplate(markdown: string): DocumentTerms {
  let heading = "Standard Terms";
  const blocks: TermsBlock[] = [];
  let section = "";
  for (const line of markdown.split(/\r?\n/)) {
    if (!line.trim()) continue;
    if (line.startsWith("# ")) {
      heading = line.slice(2).trim();
      continue;
    }
    const item = ITEM.exec(line);
    if (!item) throw new Error(`Unexpected line in template: ${line.slice(0, 60)}`);
    const [, indent, marker, text] = item;
    const depth = Math.floor(indent.length / 4);
    if (depth === 0) section = marker;
    const label = depth === 0 ? `${marker}.` : depth === 1 ? `${section}.${marker}` : `${marker}.`;
    blocks.push({ depth, label, runs: parseRuns(text) });
  }
  return { heading, blocks };
}
