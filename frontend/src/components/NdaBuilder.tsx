"use client";

import { useMemo, useState } from "react";
import { buildCoverPage, defaultFormData, missingFields, pdfFileName } from "@/lib/nda/coverPage";
import type { NdaFormData, StandardTerms } from "@/lib/nda/types";
import { NdaForm } from "./NdaForm";
import { NdaPreview } from "./NdaPreview";

type DownloadState = { status: "idle" | "working" } | { status: "error"; message: string };

/** Saves a blob to the user's computer under the given file name. */
function saveFile(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

export function NdaBuilder({ terms }: { terms: StandardTerms }) {
  const [data, setData] = useState<NdaFormData>(defaultFormData);
  const [download, setDownload] = useState<DownloadState>({ status: "idle" });
  const coverPage = useMemo(() => buildCoverPage(data), [data]);
  const missing = missingFields(data);

  async function handleDownload() {
    setDownload({ status: "working" });
    try {
      // Loaded on demand: the PDF renderer is large and only needed here.
      const [{ pdf }, { NdaPdfDocument }] = await Promise.all([
        import("@react-pdf/renderer"),
        import("./pdf/NdaPdfDocument"),
      ]);
      const blob = await pdf(<NdaPdfDocument coverPage={coverPage} terms={terms} />).toBlob();
      saveFile(blob, pdfFileName(data));
      setDownload({ status: "idle" });
    } catch (error) {
      console.error("PDF generation failed", error);
      setDownload({ status: "error", message: "Sorry, the PDF could not be created. Please try again." });
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
      <section aria-labelledby="form-heading">
        <h2 id="form-heading" className="mb-4 text-lg font-semibold text-slate-900">
          1. Enter the key details
        </h2>
        <NdaForm data={data} onChange={setData} />
      </section>

      <section aria-labelledby="preview-heading" className="min-w-0">
        <div className="sticky top-0 z-10 mb-4 flex flex-wrap items-center justify-between gap-3 bg-slate-50 py-2">
          <h2 id="preview-heading" className="text-lg font-semibold text-slate-900">
            2. Review and download
          </h2>
          <button
            type="button"
            onClick={handleDownload}
            disabled={missing.length > 0 || download.status === "working"}
            className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500 disabled:cursor-not-allowed disabled:bg-slate-400"
          >
            {download.status === "working" ? "Preparing PDF…" : "Download PDF"}
          </button>
          <div className="w-full text-sm" aria-live="polite">
            {missing.length > 0 && (
              <p className="text-amber-800">To download, fill in: {missing.join(", ")}.</p>
            )}
            {download.status === "error" && <p className="text-red-700">{download.message}</p>}
          </div>
        </div>
        <NdaPreview coverPage={coverPage} terms={terms} />
      </section>
    </div>
  );
}
