import { parseInline } from "./standardTerms";
import type { NdaFormData, Party, TextRun } from "./types";

/** One labelled section of the cover page, e.g. "Purpose". */
export interface CoverPageSection {
  heading: string;
  /** Short explanation shown under the heading, from the template. */
  hint?: string;
  lines: CoverPageLine[];
}

/** A line of cover page text; `missing` marks a required answer not yet given. */
export interface CoverPageLine {
  text: string;
  missing?: boolean;
}

export interface PartyRow {
  label: string;
  hint?: string;
  values: [string, string];
}

export interface CoverPage {
  title: string;
  intro: TextRun[];
  sections: CoverPageSection[];
  signingStatement: string;
  partyRows: PartyRow[];
  attribution: TextRun[];
}

export const STANDARD_TERMS_URL = "https://commonpaper.com/standards/mutual-nda/1.0";
export const LICENSE_URL = "https://creativecommons.org/licenses/by/4.0/";


export function emptyParty(): Party {
  return { company: "", name: "", title: "", noticeAddress: "" };
}

/** Starting values: everything unanswered, so the AI asks about each field. */
export function defaultFormData(): NdaFormData {
  return {
    purpose: "",
    effectiveDate: "",
    mndaTerm: { kind: "years", years: null },
    confidentialityTerm: { kind: "years", years: null },
    governingLaw: "",
    jurisdiction: "",
    modifications: "",
    party1: emptyParty(),
    party2: emptyParty(),
  };
}

/** Formats an ISO date (YYYY-MM-DD) as e.g. "December 2, 2026", without time zone shifts. */
export function formatDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return "";
  const [, year, month, day] = match.map(Number);
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

const validYears = (n: number | null): n is number => n !== null && Number.isInteger(n) && n >= 1;
const years = (n: number) =>`${n} year${n === 1 ? "" : "s"}`;
/** The answer, or a bracketed placeholder flagged as missing. */
const answer = (value: string, label: string, prefix = ""): CoverPageLine =>
  value.trim() ? { text: prefix + value.trim() } : { text: `${prefix}[${label}]`, missing: true };

/** Builds the filled-in cover page from the user's answers. */
export function buildCoverPage(data: NdaFormData): CoverPage {
  const { mndaTerm, confidentialityTerm } = data;
  const mndaTermLine: CoverPageLine =
    mndaTerm.kind === "untilTerminated"
      ? { text: "Continues until terminated in accordance with the terms of the MNDA." }
      : validYears(mndaTerm.years)
        ? { text: `Expires ${years(mndaTerm.years)} from Effective Date.` }
        : { text: "[MNDA Term]", missing: true };

  const confidentialityLine: CoverPageLine =
    confidentialityTerm.kind === "perpetual"
      ? { text: "In perpetuity." }
      : validYears(confidentialityTerm.years)
        ? {
            text: `${years(confidentialityTerm.years)} from Effective Date, but in the case of trade secrets until Confidential Information is no longer considered a trade secret under applicable laws.`,
          }
        : { text: "[Term of Confidentiality]", missing: true };

  const partyValues = (pick: (p: Party) => string): [string, string] => [
    pick(data.party1).trim(),
    pick(data.party2).trim(),
  ];

  return {
    title: "Mutual Non-Disclosure Agreement",
    intro: parseInline(
      `This Mutual Non-Disclosure Agreement (the “MNDA”) consists of: (1) this Cover Page (“**Cover Page**”) and (2) the Common Paper Mutual NDA Standard Terms Version 1.0 (“**Standard Terms**”) identical to those posted at [commonpaper.com/standards/mutual-nda/1.0](${STANDARD_TERMS_URL}). Any modifications of the Standard Terms should be made on the Cover Page, which will control over conflicts with the Standard Terms.`,
    ),
    sections: [
      {
        heading: "Purpose",
        hint: "How Confidential Information may be used",
        lines: [answer(data.purpose, "Purpose")],
      },
      {
        heading: "Effective Date",
        lines: [answer(formatDate(data.effectiveDate), "Effective Date")],
      },
      { heading: "MNDA Term", hint: "The length of this MNDA", lines: [mndaTermLine] },
      {
        heading: "Term of Confidentiality",
        hint: "How long Confidential Information is protected",
        lines: [confidentialityLine],
      },
      {
        heading: "Governing Law & Jurisdiction",
        lines: [
          answer(data.governingLaw, "State", "Governing Law: "),
          answer(data.jurisdiction, "City or county and state", "Jurisdiction: "),
        ],
      },
      {
        heading: "MNDA Modifications",
        lines: [{ text: data.modifications.trim() || "None." }],
      },
    ],
    signingStatement:
      "By signing this Cover Page, each party agrees to enter into this MNDA as of the Effective Date.",
    partyRows: [
      { label: "Signature", values: ["", ""] },
      { label: "Print Name", values: partyValues((p) => p.name) },
      { label: "Title", values: partyValues((p) => p.title) },
      { label: "Company", values: partyValues((p) => p.company) },
      {
        label: "Notice Address",
        hint: "Use either email or postal address",
        values: partyValues((p) => p.noticeAddress),
      },
      { label: "Date", values: ["", ""] },
    ],
    attribution: parseInline(
      `Common Paper Mutual Non-Disclosure Agreement (Version 1.0) free to use under [CC BY 4.0](${LICENSE_URL}).`,
    ),
  };
}

/** Labels of required fields that are still empty or invalid; empty when the NDA is ready. */
export function missingFields(data: NdaFormData): string[] {
  const missing: string[] = [];
  const require = (value: string, label: string) => {
    if (!value.trim()) missing.push(label);
  };

  require(data.purpose, "Purpose");
  if (!formatDate(data.effectiveDate)) missing.push("Effective Date");
  if (data.mndaTerm.kind === "years" && !validYears(data.mndaTerm.years)) {
    missing.push("MNDA Term (years)");
  }
  if (data.confidentialityTerm.kind === "years" && !validYears(data.confidentialityTerm.years)) {
    missing.push("Term of Confidentiality (years)");
  }
  require(data.governingLaw, "Governing Law");
  require(data.jurisdiction, "Jurisdiction");
  require(data.party1.company, "Party 1 company");
  require(data.party2.company, "Party 2 company");
  return missing;
}

/** File name for the download, e.g. "Mutual-NDA-Acme-Inc-and-Globex.pdf". */
export function pdfFileName(data: NdaFormData): string {
  const slug = (s: string) =>
    s
      .trim()
      .replace(/[^A-Za-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  const parties = [data.party1.company, data.party2.company].map(slug).filter(Boolean);
  return parties.length ? `Mutual-NDA-${parties.join("-and-")}.pdf` : "Mutual-NDA.pdf";
}
