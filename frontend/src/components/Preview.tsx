import type { PartyRow } from "@/lib/nda/coverPage";
import type { TextRun } from "@/lib/nda/types";

/** Template text with bold, links and defined terms (dotted underline). */
export function Runs({ runs }: { runs: TextRun[] }) {
  return runs.map((run, i) => {
    if (run.href) {
      return (
        <a key={i} href={run.href} className="text-indigo-700 underline" target="_blank" rel="noreferrer">
          {run.text}
        </a>
      );
    }
    const style = [run.bold && "font-bold", run.coverPageTerm && "underline decoration-dotted"].filter(Boolean).join(" ");
    return (
      <span key={i} className={style || undefined} title={run.coverPageTerm ? "Defined on the Cover Page" : undefined}>
        {run.text}
      </span>
    );
  });
}

/** Signature table: one column per party. */
export function PartyTable({ columns, rows }: { columns: [string, string]; rows: PartyRow[] }) {
  return (
    <table className="mt-3 w-full border-collapse text-left">
      <thead>
        <tr>
          <th className="w-1/4 border border-slate-300 p-2" />
          {columns.map((column) => (
            <th key={column} className="border border-slate-300 p-2 text-center uppercase">
              {column}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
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
  );
}

/** A page of the agreement as it will print. */
export function Paper({ children }: { children: React.ReactNode }) {
  return (
    <article className="mx-auto max-w-[8.5in] bg-white px-10 py-12 font-serif text-[13px] leading-relaxed text-slate-900 shadow-lg ring-1 ring-slate-200">
      {children}
    </article>
  );
}
