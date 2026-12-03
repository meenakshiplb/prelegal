"use client";

import { useMemo, useState } from "react";
import { buildCoverPage, defaultFormData, missingFields, pdfFileName } from "@/lib/nda/coverPage";
import { changedFields } from "@/lib/nda/edits";
import type { NdaFormData, StandardTerms } from "@/lib/nda/types";
import { NdaChat } from "./NdaChat";
import { NdaForm } from "./NdaForm";
import { NdaPreview } from "./NdaPreview";

type Tab = "chat" | "form";

const TABS: { id: Tab; label: string }[] = [
  { id: "chat", label: "Chat" },
  { id: "form", label: "Edit fields" },
];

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
  const [tab, setTab] = useState<Tab>("chat");
  // Form edits not yet reported to the AI: label to new value.
  const [formEdits, setFormEdits] = useState<Record<string, string>>({});
  // True while the AI is replying; the form is locked so its reply cannot overwrite an edit.
  const [aiPending, setAiPending] = useState(false);
  const [download, setDownload] = useState<DownloadState>({ status: "idle" });
  const coverPage = useMemo(() => buildCoverPage(data), [data]);
  const missing = missingFields(data);

  function handleFormChange(next: NdaFormData) {
    setFormEdits((edits) => ({ ...edits, ...changedFields(data, next) }));
    setData(next);
  }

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
      <section aria-labelledby="details-heading">
        <h2 id="details-heading" className="mb-4 text-lg font-semibold text-slate-900">
          1. Tell us about your NDA
        </h2>
        <div role="tablist" aria-label="How to enter details" className="mb-4 flex gap-2">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`tab-${t.id}`}
              aria-controls={`panel-${t.id}`}
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`rounded-md px-4 py-2 text-sm font-semibold ${
                tab === t.id ? "bg-indigo-600 text-white" : "bg-white text-slate-700 ring-1 ring-slate-300 hover:bg-slate-100"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {/* Both panels stay mounted so the conversation survives switching tabs. */}
        <div role="tabpanel" id="panel-chat" aria-labelledby="tab-chat" hidden={tab !== "chat"}>
          <NdaChat
            data={data}
            onChange={setData}
            formEdits={formEdits}
            onEditsSent={() => setFormEdits({})}
            onPendingChange={setAiPending}
          />
        </div>
        <div role="tabpanel" id="panel-form" aria-labelledby="tab-form" hidden={tab !== "form"}>
          {aiPending && <p className="mb-3 text-sm text-slate-500">Waiting for the AI to reply before you can edit…</p>}
          <fieldset disabled={aiPending}>
            <NdaForm data={data} onChange={handleFormChange} />
          </fieldset>
        </div>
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
