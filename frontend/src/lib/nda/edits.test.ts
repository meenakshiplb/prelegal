import { describe, expect, it } from "vitest";
import { defaultFormData } from "./coverPage";
import { changedFields, describeFields, editNote } from "./edits";

describe("changedFields", () => {
  it("is empty when nothing changed", () => {
    expect(changedFields(describeFields(defaultFormData()), describeFields(defaultFormData()))).toEqual({});
  });

  it("lists changed text, party and term fields with their new values", () => {
    const before = defaultFormData();
    const after = {
      ...before,
      governingLaw: "Delaware",
      mndaTerm: { kind: "untilTerminated" as const },
      confidentialityTerm: { kind: "years" as const, years: 3 },
      party1: { ...before.party1, company: "Acme Corporation" },
    };
    expect(changedFields(describeFields(before), describeFields(after))).toEqual({
      "MNDA term": "until terminated",
      "Term of confidentiality": "3 year(s)",
      "Governing law": "Delaware",
      "Party 1 company": "Acme Corporation",
    });
  });

  it("covers all 15 fields", () => {
    expect(describeFields(defaultFormData())).toHaveLength(15);
  });
});

describe("editNote", () => {
  it("is empty when there are no edits", () => {
    expect(editNote({})).toEqual([]);
  });

  it("describes new and cleared values", () => {
    expect(editNote({ "Party 1 company": "Acme Corporation", Jurisdiction: "" })).toEqual([
      { role: "user", content: '(Edited in the form: Party 1 company is now "Acme Corporation"; Jurisdiction was cleared.)' },
    ]);
  });

  it("does not quote long values, so the note stays within the message size limit", () => {
    const [note] = editNote({ Program: "x".repeat(12_000) });
    expect(note.content).toBe("(Edited in the form: Program was changed; its new value is in the current values.)");
  });
});
