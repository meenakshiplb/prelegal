import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseRuns, parseTemplate } from "./terms";

const TEMPLATES = path.join(__dirname, "..", "..", "..", "..", "templates");

describe("parseRuns", () => {
  it("styles titles, defined terms, bold text and links, and drops empty anchors", () => {
    const line =
      '<span class="header_3" id="1.1">Access.</span> The <span class="orderform_link">Customer</span> may <span id="8.1"></span>**not** see <https://commonpaper.com/x> or [CC BY](https://cc.org).';
    expect(parseRuns(line)).toEqual([
      { text: "Access.", bold: true },
      { text: " The " },
      { text: "Customer", coverPageTerm: true },
      { text: " may " },
      { text: "not", bold: true },
      { text: " see " },
      { text: "https://commonpaper.com/x", href: "https://commonpaper.com/x" },
      { text: " or " },
      { text: "CC BY", href: "https://cc.org" },
      { text: "." },
    ]);
  });
});

describe("parseTemplate", () => {
  it("numbers nested items", () => {
    const terms = parseTemplate("# Pilot\n\n1. Access\n    1. Use.\n    2. License.\n        a. One.\n2. Fees\n    1. Taxes.\n");
    expect(terms.heading).toBe("Pilot");
    expect(terms.blocks.map((b) => [b.depth, b.label])).toEqual([
      [0, "1."], [1, "1.1"], [1, "1.2"], [2, "a."], [0, "2."], [1, "2.1"],
    ]);
  });

  it("parses every supported template without leftover markup", () => {
    const fields = JSON.parse(readFileSync(path.join(TEMPLATES, "fields.json"), "utf8"));
    for (const doc of fields.documents) {
      const terms = parseTemplate(readFileSync(path.join(TEMPLATES, doc.template), "utf8"));
      expect(terms.heading).toBe(doc.name);
      const text = terms.blocks.flatMap((b) => b.runs.map((r) => r.text)).join(" ");
      const leftover = /.{0,40}(<\/?span|\*\*).{0,40}/.exec(text);
      expect(leftover?.[0], doc.template).toBeUndefined();
    }
  });
});

describe("parseRuns in bold passages", () => {
  it("keeps defined terms inside bold text", () => {
    expect(parseRuns('**not more than the <span class="keyterms_link">General Cap Amount</span>.**')).toEqual([
      { text: "not more than the ", bold: true },
      { text: "General Cap Amount", coverPageTerm: true, bold: true },
      { text: ".", bold: true },
    ]);
  });
});
