/** Contact and signatory details for one party to the NDA. */
export interface Party {
  company: string;
  name: string;
  title: string;
  /** Email or postal address where notices to this party are sent. */
  noticeAddress: string;
}

/** Everything the user fills in on the Mutual NDA cover page. */
export interface NdaFormData {
  purpose: string;
  /** ISO date string (YYYY-MM-DD) as produced by <input type="date">. */
  effectiveDate: string;
  mndaTerm: { kind: "years"; years: number | null } | { kind: "untilTerminated" };
  confidentialityTerm: { kind: "years"; years: number | null } | { kind: "perpetual" };
  /** US state whose law governs, e.g. "Delaware". */
  governingLaw: string;
  /** Where the courts are, e.g. "New Castle, DE". */
  jurisdiction: string;
  modifications: string;
  party1: Party;
  party2: Party;
}

/** A piece of inline text in the standard terms. */
export interface TextRun {
  text: string;
  bold?: boolean;
  /** True when the text names a term defined on the cover page, e.g. "Purpose". */
  coverPageTerm?: boolean;
  href?: string;
}

/** One numbered clause of the standard terms. */
export interface Clause {
  number: number;
  title: string;
  body: TextRun[];
}

export interface StandardTerms {
  heading: string;
  clauses: Clause[];
  attribution: TextRun[];
}
