import type { ChatMessage } from "../chat";
import type { NdaFormData, Party } from "./types";

type Term = { kind: string; years?: number | null };

const termText = (term: Term, openEnded: string) =>
  term.kind !== "years" ? openEnded : term.years == null ? "" : `${term.years} year(s)`;

const partyEntries = (n: 1 | 2, p: Party): [string, string][] => [
  [`Party ${n} company`, p.company],
  [`Party ${n} signatory name`, p.name],
  [`Party ${n} signatory title`, p.title],
  [`Party ${n} notice address`, p.noticeAddress],
];

/** Every field as a readable label and value, in form order. */
export function describeFields(data: NdaFormData): [string, string][] {
  return [
    ["Purpose", data.purpose],
    ["Effective date", data.effectiveDate],
    ["MNDA term", termText(data.mndaTerm, "until terminated")],
    ["Term of confidentiality", termText(data.confidentialityTerm, "in perpetuity")],
    ["Governing law", data.governingLaw],
    ["Jurisdiction", data.jurisdiction],
    ["Modifications", data.modifications],
    ...partyEntries(1, data.party1),
    ...partyEntries(2, data.party2),
  ];
}

/** The fields whose value differs between two versions, as label to new value. */
export function changedFields(before: NdaFormData, after: NdaFormData): Record<string, string> {
  const old = new Map(describeFields(before));
  return Object.fromEntries(describeFields(after).filter(([label, value]) => old.get(label) !== value));
}

/**
 * Chat note telling the AI about edits made in the form. Without it the model
 * tends to restate older values from the conversation and undo the edit.
 */
export function editNote(edits: Record<string, string>): ChatMessage[] {
  const parts = Object.entries(edits).map(([label, value]) =>
    value ? `${label} is now "${value}"` : `${label} was cleared`,
  );
  return parts.length ? [{ role: "user", content: `(Edited in the form: ${parts.join("; ")}.)` }] : [];
}
