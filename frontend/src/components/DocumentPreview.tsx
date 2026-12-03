import type { DocumentCover } from "@/lib/documents/cover";
import type { DocumentTerms } from "@/lib/documents/types";
import { Paper, PartyTable, Runs } from "./Preview";

const INDENT = ["", "ml-5", "ml-10", "ml-14"];

/** The completed document, laid out like the downloaded PDF. Missing answers are highlighted. */
export function DocumentPreview({ cover, terms }: { cover: DocumentCover; terms: DocumentTerms }) {
  return (
    <Paper>
      {cover.parts.map((part) => (
        <section key={part.title} className="mb-10">
          <h2 className="text-center text-xl font-bold">{cover.title}</h2>
          <p className="text-center text-sm font-semibold uppercase tracking-wide text-slate-600">{part.title}</p>
          <p className="mt-5 text-justify">{part.intro}</p>
          {part.sections.map((section) => (
            <div key={section.heading} className="mt-5">
              {part.sections.length > 1 || section.heading !== part.title ? (
                <h3 className="mb-2 font-bold">{section.heading}</h3>
              ) : null}
              <dl className="space-y-2">
                {section.rows.map((row) => (
                  <div key={row.label}>
                    <dt className="font-bold">{row.label}</dt>
                    <dd className={`whitespace-pre-line ${row.missing ? "bg-amber-100 text-amber-900" : ""}`}>{row.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
          <p className="mt-6">{part.signingStatement}</p>
          <PartyTable columns={cover.roles} rows={part.partyRows} />
        </section>
      ))}
      <p className="text-xs text-slate-500">
        <Runs runs={cover.attribution} />
      </p>

      <hr className="my-10 border-slate-300" />

      <h2 className="text-center text-xl font-bold">{terms.heading}</h2>
      <div className="mt-6 space-y-2 text-justify">
        {terms.blocks.map((block, i) => (
          <p key={i} className={`${INDENT[block.depth] ?? INDENT.at(-1)} ${block.depth === 0 ? "mt-4" : ""}`}>
            {block.label} <Runs runs={block.runs} />
          </p>
        ))}
      </div>
    </Paper>
  );
}
