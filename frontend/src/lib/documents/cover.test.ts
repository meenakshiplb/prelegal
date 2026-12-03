import { describe, expect, it } from "vitest";
import { buildCover, describeDocument, emptyDocument, missingDocumentFields, pdfFileName } from "./cover";
import type { DocumentSpec } from "./types";

const field = (key: string, label: string, required: boolean, type: "text" | "date" = "text") => ({ key, label, type, required, help: "" });

const PILOT: DocumentSpec = {
  id: "pilot-agreement",
  name: "Pilot Agreement",
  template: "pilot-agreement.md",
  layout: "pilot",
  parties: ["Provider", "Customer"],
  sections: [{ title: "Order Form", fields: [field("effectiveDate", "Effective Date", true, "date"), field("fees", "Fees", false)] }],
};
const CSA: DocumentSpec = {
  ...PILOT,
  name: "Cloud Service Agreement",
  layout: "csa",
  sections: [
    { title: "Cover Page", fields: [field("governingLaw", "Governing Law", true)] },
    { title: "Order Form", fields: [field("fees", "Fees", true)] },
  ],
};

describe("buildCover", () => {
  it("shows answers, formats dates, flags missing required answers and fills optional ones with None", () => {
    const cover = buildCover(PILOT, { ...emptyDocument("Acme"), terms: {} });
    expect(cover.parts).toHaveLength(1);
    expect(cover.parts[0].title).toBe("Order Form");
    expect(cover.parts[0].sections[0].rows).toEqual([
      { label: "Effective Date", value: "[Effective Date]", missing: true },
      { label: "Fees", value: "None." },
    ]);
    const filled = buildCover(PILOT, { ...emptyDocument("Acme"), terms: { effectiveDate: "2027-01-05", fees: " $500 " } });
    expect(filled.parts[0].sections[0].rows.map((r) => r.value)).toEqual(["January 5, 2027", "$500"]);
    expect(filled.parts[0].partyRows.find((r) => r.label === "Company")?.values).toEqual(["Acme", ""]);
  });

  it("gives generic documents one cover page and the CSA a signed page per section", () => {
    expect(buildCover({ ...PILOT, layout: "generic" }, emptyDocument()).parts.map((p) => p.title)).toEqual(["Cover Page"]);
    const csa = buildCover(CSA, emptyDocument());
    expect(csa.parts.map((p) => p.title)).toEqual(["Cover Page", "Order Form"]);
    expect(csa.parts[1].signingStatement).toBe("By signing this order form, each party agrees to the Cloud Service Agreement.");
  });
});

describe("missingDocumentFields", () => {
  it("lists missing companies by role, then required fields; invalid dates count as missing", () => {
    expect(missingDocumentFields(PILOT, { ...emptyDocument(), terms: { effectiveDate: "soon" } })).toEqual([
      "Provider company",
      "Customer company",
      "Effective Date",
    ]);
    expect(missingDocumentFields(PILOT, { ...emptyDocument("A", "B"), terms: { effectiveDate: "2027-01-05" } })).toEqual([]);
  });
});

describe("describeDocument", () => {
  it("labels party details by role and fields by label", () => {
    const entries = describeDocument(PILOT, { ...emptyDocument("Acme"), terms: { fees: "$1" } });
    expect(entries).toContainEqual(["Provider company", "Acme"]);
    expect(entries).toContainEqual(["Customer notice address", ""]);
    expect(entries).toContainEqual(["Fees", "$1"]);
    expect(entries).toHaveLength(10);
  });
});

describe("pdfFileName", () => {
  it("names the file after the document and companies", () => {
    expect(pdfFileName("Pilot Agreement", "Acme, Inc.", "Globex")).toBe("Pilot-Agreement-Acme-Inc-and-Globex.pdf");
    expect(pdfFileName("Pilot Agreement", "", "")).toBe("Pilot-Agreement.pdf");
  });
});
