import type { CoverPage } from "@/lib/nda/coverPage";
import type { StandardTerms, TextRun } from "@/lib/nda/types";

function Runs({ runs }: { runs: TextRun[] }) {
  return runs.map((run, i) => {
    if (run.href) {
      return (
        <a key={i} href={run.href} className="text-indigo-700 underline" target="_blank" rel="noreferrer">
          {run.text}
        </a>
      );
    }
    if (run.bold) return <strong key={i}>{run.text}</strong>;
    if (run.coverPageTerm) {
      return (
        <span key={i} className="underline decoration-dotted" title="Defined on the Cover Page">
          {run.text}
        </span>
      );
    }
    return <span key={i}>{run.text}</span>;
  });
}

/** The completed NDA, laid out like the downloaded PDF. Missing answers are highlighted. */
export function NdaPreview({ coverPage, terms }: { coverPage: CoverPage; terms: StandardTerms }) {
  return (
    <article className="mx-auto max-w-[8.5in] bg-white px-10 py-12 font-serif text-[13px] leading-relaxed text-slate-900 shadow-lg ring-1 ring-slate-200">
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
      <table className="mt-3 w-full border-collapse text-left">
        <thead>
          <tr>
            <th className="w-1/4 border border-slate-300 p-2" />
            <th className="border border-slate-300 p-2 text-center">PARTY 1</th>
            <th className="border border-slate-300 p-2 text-center">PARTY 2</th>
          </tr>
        </thead>
        <tbody>
          {coverPage.partyRows.map((row) => (
            <tr key={row.label}>
              <th scope="row" className="border border-slate-300 p-2 align-top font-semibold">
                {row.label}
                {row.hint && <span className="block text-xs font-normal italic text-slate-500">{row.hint}</span>}
              </th>
              {row.values.map((value, i) => (
                <td key={i} className="h-10 whitespace-pre-line border border-slate-300 p-2 align-top">
                  {value}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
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
    </article>
  );
}
