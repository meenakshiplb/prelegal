import type { CoverPage } from "@/lib/nda/coverPage";
import type { StandardTerms } from "@/lib/nda/types";
import { Paper, PartyTable, Runs } from "./Preview";

/** The completed NDA, laid out like the downloaded PDF. Missing answers are highlighted. */
export function NdaPreview({ coverPage, terms }: { coverPage: CoverPage; terms: StandardTerms }) {
  return (
    <Paper>
      <h2 className="text-center text-xl font-bold">{coverPage.title}</h2>
      <p className="mt-6 text-justify">
        <Runs runs={coverPage.intro} />
      </p>

      {coverPage.sections.map((section) => (
        <section key={section.heading} className="mt-5">
          <h3 className="font-bold">{section.heading}</h3>
          {section.hint && <p className="text-xs italic text-slate-500">{section.hint}</p>}
          <div className="mt-1 space-y-1 whitespace-pre-line">
            {section.lines.map((line, i) => (
              <p key={i} className={line.missing ? "bg-amber-100 text-amber-900" : undefined}>
                {line.text}
              </p>
            ))}
          </div>
        </section>
      ))}

      <p className="mt-6">{coverPage.signingStatement}</p>
      <PartyTable columns={["Party 1", "Party 2"]} rows={coverPage.partyRows} />
      <p className="mt-3 text-xs text-slate-500">
        <Runs runs={coverPage.attribution} />
      </p>

      <hr className="my-10 border-slate-300" />

      <h2 className="text-center text-xl font-bold">{terms.heading}</h2>
      <ol className="mt-6 space-y-3 text-justify">
        {terms.clauses.map((clause) => (
          <li key={clause.number}>
            {clause.number}. <strong>{clause.title}</strong>. <Runs runs={clause.body} />
          </li>
        ))}
      </ol>
      <p className="mt-6 text-xs text-slate-500">
        <Runs runs={terms.attribution} />
      </p>
    </Paper>
  );
}
