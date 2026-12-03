import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildCoverPage, defaultFormData, formatDate, missingFields, pdfFileName } from "./coverPage";
import { parseInline, parseStandardTerms } from "./standardTerms";
import type { NdaFormData } from "./types";

const template = readFileSync(path.join(__dirname, "../../../../templates/mutual-nda.md"), "utf8");

function completeData(): NdaFormData {
  return {
    ...defaultFormData(),
    purpose: "Evaluating a partnership.",
    effectiveDate: "2026-12-02",
    mndaTerm: { kind: "years", years: 1 },
    confidentialityTerm: { kind: "years", years: 1 },
    governingLaw: "Delaware",
    jurisdiction: "New Castle, DE",
    party1: { company: "Acme, Inc.", name: "Ada Lovelace", title: "CEO", noticeAddress: "legal@acme.test" },
    party2: { company: "Globex LLC", name: "Hank Scorpio", title: "President", noticeAddress: "1 Globex Way" },
  };
}

const sectionText = (data: NdaFormData, heading: string) =>
  buildCoverPage(data)
    .sections.find((s) => s.heading === heading)!
    .lines.map((l) => l.text)
    .join("\n");

describe("parseInline", () => {
  it("splits bold text, cover page terms and links into runs", () => {
    expect(
      parseInline('Use for the <span class="coverpage_link">Purpose</span> (“**MNDA**”), see [site](https://x.test).'),
    ).toEqual([
      { text: "Use for the " },
      { text: "Purpose", coverPageTerm: true },
      { text: " (“" },
      { text: "MNDA", bold: true },
      { text: "”), see " },
      { text: "site", href: "https://x.test" },
      { text: "." },
    ]);
  });
});

describe("parseStandardTerms", () => {
  const terms = parseStandardTerms(template);

  it("reads all 11 numbered clauses of the template in order", () => {
    expect(terms.heading).toBe("Standard Terms");
    expect(terms.clauses.map((c) => c.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(terms.clauses[0].title).toBe("Introduction");
    expect(terms.clauses[10].title).toBe("General");
  });

  it("leaves no raw markup in the parsed text", () => {
    const allText = terms.clauses.flatMap((c) => c.body).map((r) => r.text).join("");
    expect(allText).not.toMatch(/<span|\*\*|\]\(/);
  });

  it("marks references to cover page terms", () => {
    const terms9 = terms.clauses[8].body.filter((r) => r.coverPageTerm).map((r) => r.text);
    expect(terms9).toEqual(["Governing Law", "Governing Law", "Jurisdiction", "Jurisdiction"]);
  });

  it("keeps the CC BY 4.0 attribution with its link", () => {
    expect(terms.attribution).toContainEqual({
      text: "CC BY 4.0",
      href: "https://creativecommons.org/licenses/by/4.0/",
    });
  });

  it("rejects a document with no clauses", () => {
    expect(() => parseStandardTerms("# Standard Terms\n\nNothing here.")).toThrow(/No numbered clauses/);
  });
});

describe("buildCoverPage", () => {
  it("fills in the user's answers", () => {
    const data = completeData();
    expect(sectionText(data, "Effective Date")).toBe("December 2, 2026");
    expect(sectionText(data, "Governing Law & Jurisdiction")).toBe(
      "Governing Law: Delaware\nJurisdiction: New Castle, DE",
    );
    expect(sectionText(data, "MNDA Modifications")).toBe("None.");

    const rows = buildCoverPage(data).partyRows;
    expect(rows.find((r) => r.label === "Company")!.values).toEqual(["Acme, Inc.", "Globex LLC"]);
    expect(rows.find((r) => r.label === "Signature")!.values).toEqual(["", ""]);
  });

  it("words the terms in years or as open-ended", () => {
    const data = completeData();
    expect(sectionText(data, "MNDA Term")).toBe("Expires 1 year from Effective Date.");
    expect(sectionText({ ...data, mndaTerm: { kind: "years", years: 3 } }, "MNDA Term")).toBe(
      "Expires 3 years from Effective Date.",
    );
    expect(sectionText({ ...data, mndaTerm: { kind: "untilTerminated" } }, "MNDA Term")).toBe(
      "Continues until terminated in accordance with the terms of the MNDA.",
    );
    expect(sectionText({ ...data, confidentialityTerm: { kind: "years", years: 2 } }, "Term of Confidentiality")).toMatch(
      /^2 years from Effective Date, but in the case of trade secrets/,
    );
    expect(sectionText({ ...data, confidentialityTerm: { kind: "perpetual" } }, "Term of Confidentiality")).toBe(
      "In perpetuity.",
    );
  });

  it("flags unanswered required fields with placeholders", () => {
    const lines = buildCoverPage(defaultFormData()).sections.flatMap((s) => s.lines);
    expect(lines.filter((l) => l.missing).map((l) => l.text)).toEqual([
      "[Purpose]",
      "[Effective Date]",
      "[MNDA Term]",
      "[Term of Confidentiality]",
      "Governing Law: [State]",
      "Jurisdiction: [City or county and state]",
    ]);
  });
});

describe("missingFields", () => {
  it("is empty when every required field is filled in", () => {
    expect(missingFields(completeData())).toEqual([]);
  });

  it("lists what is still needed", () => {
    expect(missingFields(defaultFormData())).toEqual([
      "Purpose",
      "Effective Date",
      "MNDA Term (years)",
      "Term of Confidentiality (years)",
      "Governing Law",
      "Jurisdiction",
      "Party 1 company",
      "Party 2 company",
    ]);
  });

  it("rejects a term that is not a whole number of years", () => {
    expect(missingFields({ ...completeData(), mndaTerm: { kind: "years", years: 1.5 } })).toEqual([
      "MNDA Term (years)",
    ]);
    expect(missingFields({ ...completeData(), mndaTerm: { kind: "years", years: null } })).toEqual([
      "MNDA Term (years)",
    ]);
    expect(missingFields({ ...completeData(), confidentialityTerm: { kind: "years", years: 0 } })).toEqual([
      "Term of Confidentiality (years)",
    ]);
  });
});

describe("formatDate", () => {
  it("formats ISO dates without shifting the day", () => {
    expect(formatDate("2026-01-01")).toBe("January 1, 2026");
    expect(formatDate("")).toBe("");
    expect(formatDate("not a date")).toBe("");
  });
});

describe("pdfFileName", () => {
  it("names the file after both companies", () => {
    expect(pdfFileName(completeData())).toBe("Mutual-NDA-Acme-Inc-and-Globex-LLC.pdf");
    expect(pdfFileName(defaultFormData())).toBe("Mutual-NDA.pdf");
  });
});
