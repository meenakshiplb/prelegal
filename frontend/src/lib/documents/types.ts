import type { Party, TextRun } from "../nda/types";

/** Id the chat uses for the Mutual NDA, which has its own cover page and form. */
export const NDA_ID = "mutual-nda";
export const NDA_NAME = "Mutual Non-Disclosure Agreement";

/** One deal-specific field of a document, from templates/fields.json. */
export interface FieldSpec {
  key: string;
  label: string;
  type: "text" | "longtext" | "date";
  required: boolean;
  help: string;
}

export interface SectionSpec {
  title: string;
  fields: FieldSpec[];
}

/** A supported document other than the Mutual NDA, from templates/fields.json. */
export interface DocumentSpec {
  id: string;
  name: string;
  template: string;
  /** "generic": one cover page; "pilot": one order form; "csa": a signed page per section. */
  layout: "generic" | "csa" | "pilot";
  /** The two parties' roles, e.g. ["Provider", "Customer"]. */
  parties: [string, string];
  sections: SectionSpec[];
}

/** The user's answers for a document: both parties and each field by key. */
export interface DocumentFields {
  party1: Party;
  party2: Party;
  terms: Record<string, string>;
}

/** One numbered item of the standard terms; depth 0 is a top-level section. */
export interface TermsBlock {
  depth: number;
  label: string;
  runs: TextRun[];
}

export interface DocumentTerms {
  heading: string;
  blocks: TermsBlock[];
}

export interface SupportedDocument {
  spec: DocumentSpec;
  terms: DocumentTerms;
}
