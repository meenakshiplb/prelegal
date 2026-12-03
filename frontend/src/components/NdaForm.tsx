"use client";

import type { NdaFormData, Party } from "@/lib/nda/types";

interface NdaFormProps {
  data: NdaFormData;
  onChange: (data: NdaFormData) => void;
}

const inputClass =
  "mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500";
const labelClass = "block text-sm font-medium text-slate-700";

export function Fieldset({ legend, children }: { legend: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-4 rounded-lg border border-slate-200 bg-white p-5">
      <legend className="px-1 text-sm font-semibold text-slate-900">{legend}</legend>
      {children}
    </fieldset>
  );
}

export function TextField(props: {
  id: string;
  type?: "text" | "date";
  help?: string;
  /** Matches the server's limit for the field. */
  maxLength?: number;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  multiline?: boolean;
}) {
  const { id, type = "text", help, maxLength = 500, label, value, onChange, placeholder, required, multiline } = props;
  const common = {
    id,
    value,
    placeholder,
    required,
    maxLength,
    className: inputClass,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      onChange(e.target.value),
  };
  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {label}
        {required && <span className="text-red-600"> *</span>}
      </label>
      {help && <p className="mt-0.5 text-xs text-slate-500">{help}</p>}
      {multiline ? <textarea rows={3} {...common} /> : <input type={type} {...common} />}
    </div>
  );
}

/** Radio pair for a term that is either a number of years or open-ended. */
function TermField(props: {
  name: string;
  label: string;
  isYears: boolean;
  /** Null until answered. */
  years: number | null;
  openEndedLabel: string;
  onYears: (years: number | null) => void;
  onOpenEnded: () => void;
  yearsSuffix: string;
}) {
  const { name, label, isYears, years, openEndedLabel, onYears, onOpenEnded, yearsSuffix } = props;
  return (
    <div role="radiogroup" aria-label={label}>
      <span className={labelClass}>{label}</span>
      <div className="mt-2 space-y-2 text-sm text-slate-700">
        <label className="flex flex-wrap items-center gap-2">
          <input
            type="radio"
            name={name}
            aria-label={`${label}: a fixed number of years`}
            checked={isYears}
            onChange={() => onYears(null)}
          />
          <input
            type="number"
            min={1}
            step={1}
            aria-label={`${label} in years`}
            disabled={!isYears}
            value={isYears ? (years ?? "") : ""}
            onChange={(e) => onYears(Number.isNaN(e.target.valueAsNumber) ? null : e.target.valueAsNumber)}
            className="w-20 rounded-md border border-slate-300 px-2 py-1 disabled:bg-slate-100"
          />
          <span>{yearsSuffix}</span>
        </label>
        <label className="flex items-center gap-2">
          <input
            type="radio"
            name={name}
            aria-label={`${label}: ${openEndedLabel}`}
            checked={!isYears}
            onChange={onOpenEnded}
          />
          <span>{openEndedLabel}</span>
        </label>
      </div>
    </div>
  );
}

export function PartyFields({
  prefix,
  legend,
  party,
  onChange,
}: {
  prefix: string;
  legend: string;
  party: Party;
  onChange: (party: Party) => void;
}) {
  const set = (field: keyof Party) => (value: string) => onChange({ ...party, [field]: value });
  return (
    <Fieldset legend={legend}>
      <TextField id={`${prefix}-company`} label="Company" value={party.company} onChange={set("company")} required />
      <TextField id={`${prefix}-name`} label="Signatory name" value={party.name} onChange={set("name")} />
      <TextField id={`${prefix}-title`} label="Signatory title" value={party.title} onChange={set("title")} />
      <TextField
        id={`${prefix}-address`}
        label="Notice address (email or postal)"
        value={party.noticeAddress}
        onChange={set("noticeAddress")}
      />
    </Fieldset>
  );
}

export function NdaForm({ data, onChange }: NdaFormProps) {
  const set = <K extends keyof NdaFormData>(key: K, value: NdaFormData[K]) =>
    onChange({ ...data, [key]: value });

  return (
    <form className="space-y-6" onSubmit={(e) => e.preventDefault()}>
      <Fieldset legend="Agreement">
        <TextField
          id="purpose"
          label="Purpose (how Confidential Information may be used)"
          value={data.purpose}
          onChange={(v) => set("purpose", v)}
          required
          maxLength={2000}
          multiline
        />
        <div>
          <label htmlFor="effective-date" className={labelClass}>
            Effective Date<span className="text-red-600"> *</span>
          </label>
          <input
            id="effective-date"
            type="date"
            required
            value={data.effectiveDate}
            onChange={(e) => set("effectiveDate", e.target.value)}
            className={inputClass}
          />
        </div>
        <TermField
          name="mnda-term"
          label="MNDA Term"
          isYears={data.mndaTerm.kind === "years"}
          years={data.mndaTerm.kind === "years" ? data.mndaTerm.years : null}
          yearsSuffix="year(s) from Effective Date"
          openEndedLabel="Continues until terminated"
          onYears={(years) => set("mndaTerm", { kind: "years", years })}
          onOpenEnded={() => set("mndaTerm", { kind: "untilTerminated" })}
        />
        <TermField
          name="confidentiality-term"
          label="Term of Confidentiality"
          isYears={data.confidentialityTerm.kind === "years"}
          years={data.confidentialityTerm.kind === "years" ? data.confidentialityTerm.years : null}
          yearsSuffix="year(s) from Effective Date (trade secrets protected while they remain trade secrets)"
          openEndedLabel="In perpetuity"
          onYears={(years) => set("confidentialityTerm", { kind: "years", years })}
          onOpenEnded={() => set("confidentialityTerm", { kind: "perpetual" })}
        />
      </Fieldset>

      <Fieldset legend="Governing Law & Jurisdiction">
        <TextField
          id="governing-law"
          label="Governing law (state)"
          placeholder="e.g. Delaware"
          value={data.governingLaw}
          onChange={(v) => set("governingLaw", v)}
          required
        />
        <TextField
          id="jurisdiction"
          label="Jurisdiction (city or county and state of the courts)"
          placeholder="e.g. New Castle, DE"
          value={data.jurisdiction}
          onChange={(v) => set("jurisdiction", v)}
          required
        />
      </Fieldset>

      <PartyFields prefix="party1" legend="Party 1" party={data.party1} onChange={(p) => set("party1", p)} />
      <PartyFields prefix="party2" legend="Party 2" party={data.party2} onChange={(p) => set("party2", p)} />

      <Fieldset legend="MNDA Modifications">
        <TextField
          id="modifications"
          label="Changes to the Standard Terms (optional)"
          placeholder="Leave blank for none"
          value={data.modifications}
          onChange={(v) => set("modifications", v)}
          maxLength={5000}
          multiline
        />
      </Fieldset>
    </form>
  );
}
