import type { ChatMessage } from "../chat";
import type { NdaFormData, Party } from "./types";

type Term = { kind: string; years?: number | null };

const MAX_QUOTED = 200;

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

/** The answers whose value differs between two versions (labelled entries), as label to new value. */
export function changedFields(before: [string, string][], after: [string, string][]): Record<string, string> {
  const old = new Map(before);
  return Object.fromEntries(after.filter(([label, value]) => old.get(label) !== value));
}

/**
 * Chat note telling the AI about edits made in the form. Without it the model
 * tends to restate older values from the conversation and undo the edit.
 */
export function editNote(edits: Record<string, string>): ChatMessage[] {
  // Long values are not quoted: the AI also gets every current value, and the
  // note must stay within the server's message size limit.
  const parts = Object.entries(edits).map(([label, value]) =>
    !value
      ? `${label} was cleared`
      : value.length > MAX_QUOTED
        ? `${label} was changed; its new value is in the current values`
        : `${label} is now "${value}"`,
  );
  return parts.length ? [{ role: "user", content: `(Edited in the form: ${parts.join("; ")}.)` }] : [];
}
