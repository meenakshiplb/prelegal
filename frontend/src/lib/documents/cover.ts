import { emptyParty, formatDate, LICENSE_URL, type PartyRow } from "../nda/coverPage";
import { parseInline } from "../nda/standardTerms";
import type { Party, TextRun } from "../nda/types";
import type { DocumentFields, DocumentSpec, FieldSpec, SectionSpec } from "./types";

/** One answered field on a cover page; `missing` marks a required answer not yet given. */
export interface CoverRow {
  label: string;
  value: string;
  missing?: boolean;
}

/** A page the parties sign: the cover page, or an order form. */
export interface CoverPart {
  title: string;
  intro: string;
  sections: { heading: string; rows: CoverRow[] }[];
  signingStatement: string;
  partyRows: PartyRow[];
}

export interface DocumentCover {
  title: string;
  roles: [string, string];
  parts: CoverPart[];
  attribution: TextRun[];
}

/** Blank answers, keeping the given company names. */
export function emptyDocument(company1 = "", company2 = ""): DocumentFields {
  return { party1: { ...emptyParty(), company: company1 }, party2: { ...emptyParty(), company: company2 }, terms: {} };
}

const allFields = (spec: DocumentSpec) => spec.sections.flatMap((s) => s.fields);
const isAnswered = (field: FieldSpec, value: string) =>
  field.type === "date" ? formatDate(value) !== "" : value.trim() !== "";

function row(field: FieldSpec, value = ""): CoverRow {
  if (isAnswered(field, value)) {
    return { label: field.label, value: field.type === "date" ? formatDate(value) : value.trim() };
  }
  return field.required ? { label: field.label, value: `[${field.label}]`, missing: true } : { label: field.label, value: "None." };
}

function partyRows(data: DocumentFields): PartyRow[] {
  const values = (pick: (p: Party) => string): [string, string] => [pick(data.party1).trim(), pick(data.party2).trim()];
  return [
    { label: "Signature", values: ["", ""] },
    { label: "Print Name", values: values((p) => p.name) },
    { label: "Title", values: values((p) => p.title) },
    { label: "Company", values: values((p) => p.company) },
    { label: "Notice Address", hint: "Use either email or postal address", values: values((p) => p.noticeAddress) },
    { label: "Date", values: ["", ""] },
  ];
}

/** The pages to sign: one cover page, one order form (Pilot), or one page per section (CSA). */
function groupSections(spec: DocumentSpec): { title: string; sections: SectionSpec[] }[] {
  if (spec.layout === "csa") return spec.sections.map((s) => ({ title: s.title, sections: [s] }));
  return [{ title: spec.layout === "pilot" ? "Order Form" : "Cover Page", sections: spec.sections }];
}

/** Builds the filled-in cover page(s) from the user's answers. */
export function buildCover(spec: DocumentSpec, data: DocumentFields): DocumentCover {
  const parts = groupSections(spec).map(({ title, sections }) => {
    const page = title.toLowerCase();
    return {
      title,
      intro:
        `This ${page} is part of the ${spec.name} between the parties below. ` +
        `The Common Paper ${spec.name} Standard Terms that follow apply to it, and the terms defined on this ${page} are used in them.`,
      sections: sections.map((s) => ({ heading: s.title, rows: s.fields.map((f) => row(f, data.terms[f.key])) })),
      signingStatement: `By signing this ${page}, each party agrees to the ${spec.name}.`,
      partyRows: partyRows(data),
    };
  });
  return {
    title: spec.name,
    roles: spec.parties,
    parts,
    attribution: parseInline(`Common Paper ${spec.name} free to use under [CC BY 4.0](${LICENSE_URL}).`),
  };
}

/** Labels of required answers still missing, in the order the AI asks for them; empty when ready. */
export function missingDocumentFields(spec: DocumentSpec, data: DocumentFields): string[] {
  const [role1, role2] = spec.parties;
  const missing = [
    ...(data.party1.company.trim() ? [] : [`${role1} company`]),
    ...(data.party2.company.trim() ? [] : [`${role2} company`]),
  ];
  for (const field of allFields(spec)) {
    if (field.required && !isAnswered(field, data.terms[field.key] ?? "")) missing.push(field.label);
  }
  return missing;
}

/** Every answer as a readable label and value, for telling the AI about form edits. */
export function describeDocument(spec: DocumentSpec, data: DocumentFields): [string, string][] {
  const party = (role: string, p: Party): [string, string][] => [
    [`${role} company`, p.company],
    [`${role} signatory name`, p.name],
    [`${role} signatory title`, p.title],
    [`${role} notice address`, p.noticeAddress],
  ];
  return [
    ...party(spec.parties[0], data.party1),
    ...party(spec.parties[1], data.party2),
    ...allFields(spec).map((f): [string, string] => [f.label, data.terms[f.key] ?? ""]),
  ];
}

/** File name for the download, e.g. "Pilot-Agreement-Acme-Inc-and-Globex.pdf". */
export function pdfFileName(documentName: string, company1: string, company2: string): string {
  const slug = (s: string) => s.trim().replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const parties = [company1, company2].map(slug).filter(Boolean);
  return [slug(documentName), ...(parties.length ? [parties.join("-and-")] : [])].join("-") + ".pdf";
}
