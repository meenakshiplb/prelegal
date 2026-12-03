"use client";

import type { DocumentFields, DocumentSpec } from "@/lib/documents/types";
import { Fieldset, PartyFields, TextField } from "./NdaForm";

interface DocumentFormProps {
  spec: DocumentSpec;
  data: DocumentFields;
  onChange: (data: DocumentFields) => void;
}

/** Form for any document in templates/fields.json: one fieldset per section, then the two parties. */
export function DocumentForm({ spec, data, onChange }: DocumentFormProps) {
  const setTerm = (key: string) => (value: string) => onChange({ ...data, terms: { ...data.terms, [key]: value } });
  const [role1, role2] = spec.parties;

  return (
    <form className="space-y-6" onSubmit={(e) => e.preventDefault()}>
      {spec.sections.map((section) => (
        <Fieldset key={section.title} legend={section.title}>
          {section.fields.map((field) => (
            <TextField
              key={field.key}
              id={`${spec.id}-${field.key}`}
              type={field.type === "date" ? "date" : "text"}
              label={field.required ? field.label : `${field.label} (optional)`}
              help={field.help}
              value={data.terms[field.key] ?? ""}
              onChange={setTerm(field.key)}
              required={field.required}
              multiline={field.type === "longtext"}
              maxLength={field.type === "longtext" ? 5000 : 500}
            />
          ))}
        </Fieldset>
      ))}
      <PartyFields prefix="party1" legend={role1} party={data.party1} onChange={(party1) => onChange({ ...data, party1 })} />
      <PartyFields prefix="party2" legend={role2} party={data.party2} onChange={(party2) => onChange({ ...data, party2 })} />
    </form>
  );
}
