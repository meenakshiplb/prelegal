import type { Clause, StandardTerms, TextRun } from "./types";

// Inline markup used in Common Paper templates: **bold**,
// <span class="coverpage_link">Term</span> and [text](url).
const INLINE_PATTERN =
  /\*\*(.+?)\*\*|<span class="coverpage_link">(.+?)<\/span>|\[(.+?)\]\((.+?)\)/g;

const CLAUSE_PATTERN = /^(\d+)\.\s+\*\*(.+?)\*\*\.\s+(.*)$/;

/** Splits a line of template markdown into styled text runs. */
export function parseInline(line: string): TextRun[] {
  const runs: TextRun[] = [];
  let last = 0;
  for (const match of line.matchAll(INLINE_PATTERN)) {
    if (match.index > last) runs.push({ text: line.slice(last, match.index) });
    const [, bold, term, linkText, href] = match;
    if (bold !== undefined) runs.push({ text: bold, bold: true });
    else if (term !== undefined) runs.push({ text: term, coverPageTerm: true });
    else runs.push({ text: linkText, href });
    last = match.index + match[0].length;
  }
  if (last < line.length) runs.push({ text: line.slice(last) });
  return runs;
}

/**
 * Parses the Common Paper Mutual NDA standard terms (templates/mutual-nda.md)
 * into a heading, numbered clauses and the closing attribution line.
 */
export function parseStandardTerms(markdown: string): StandardTerms {
  const lines = markdown
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  let heading = "Standard Terms";
  const clauses: Clause[] = [];
  const attribution: TextRun[] = [];

  for (const line of lines) {
    if (line.startsWith("# ")) {
      heading = line.slice(2).trim();
      continue;
    }
    const clause = CLAUSE_PATTERN.exec(line);
    if (clause) {
      clauses.push({
        number: Number(clause[1]),
        title: clause[2],
        body: parseInline(clause[3]),
      });
    } else {
      attribution.push(...parseInline(line));
    }
  }

  if (clauses.length === 0) {
    throw new Error("No numbered clauses found in the Mutual NDA standard terms template.");
  }
  return { heading, clauses, attribution };
}
