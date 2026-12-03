"use client";

import { type ReactElement, useState } from "react";
import type { DocumentProps } from "@react-pdf/renderer";
import type { ChatState } from "@/lib/chat";
import { buildCover, describeDocument, emptyDocument, missingDocumentFields, pdfFileName } from "@/lib/documents/cover";
import { NDA_ID, NDA_NAME, type DocumentFields, type DocumentSpec, type SupportedDocument } from "@/lib/documents/types";
import { buildCoverPage, defaultFormData, missingFields } from "@/lib/nda/coverPage";
import { changedFields, describeFields } from "@/lib/nda/edits";
import type { NdaFormData, StandardTerms } from "@/lib/nda/types";
import { Chat } from "./Chat";
import { DocumentForm } from "./DocumentForm";
import { DocumentPreview } from "./DocumentPreview";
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

const initialState = (): ChatState => ({
  docType: null,
  pendingSwitch: null,
  nda: defaultFormData(),
  document: emptyDocument(),
});

interface DocumentBuilderProps {
  ndaTerms: StandardTerms;
  documents: SupportedDocument[];
}

export function DocumentBuilder({ ndaTerms, documents }: DocumentBuilderProps) {
  const [state, setState] = useState<ChatState>(initialState);
  const [tab, setTab] = useState<Tab>("chat");
  // Form edits not yet reported to the AI: label to new value.
  const [formEdits, setFormEdits] = useState<Record<string, string>>({});
  // True while the AI is replying; the form is locked so its reply cannot overwrite an edit.
  const [aiPending, setAiPending] = useState(false);
  const [download, setDownload] = useState<DownloadState>({ status: "idle" });

  const isNda = state.docType === NDA_ID;
  const current = documents.find((d) => d.spec.id === state.docType);
  const name = isNda ? NDA_NAME : current?.spec.name;
  const missing = isNda ? missingFields(state.nda) : current ? missingDocumentFields(current.spec, state.document) : null;

  /** Records which answers changed, so the next chat message can tell the AI about them. */
  function recordEdits(before: [string, string][], after: [string, string][]) {
    setFormEdits((edits) => ({ ...edits, ...changedFields(before, after) }));
  }

  function handleNdaChange(nda: NdaFormData) {
    recordEdits(describeFields(state.nda), describeFields(nda));
    setState({ ...state, nda });
  }

  function handleDocumentChange(spec: DocumentSpec, document: DocumentFields) {
    recordEdits(describeDocument(spec, state.document), describeDocument(spec, document));
    setState({ ...state, document });
  }

  /** The PDF for the chosen document and its file name. Only called once a document is chosen. */
  async function buildPdf(): Promise<{ file: ReactElement<DocumentProps>; fileName: string }> {
    if (isNda) {
      const { NdaPdfDocument } = await import("./pdf/NdaPdfDocument");
      const { party1, party2 } = state.nda;
      return {
        file: <NdaPdfDocument coverPage={buildCoverPage(state.nda)} terms={ndaTerms} />,
        fileName: pdfFileName("Mutual NDA", party1.company, party2.company),
      };
    }
    const { spec, terms } = current!;
    const { DocumentPdf } = await import("./pdf/DocumentPdf");
    return {
      file: <DocumentPdf cover={buildCover(spec, state.document)} terms={terms} />,
      fileName: pdfFileName(spec.name, state.document.party1.company, state.document.party2.company),
    };
  }

  async function handleDownload() {
    setDownload({ status: "working" });
    try {
      // Loaded on demand: the PDF renderer is large and only needed here.
      const [{ pdf }, { file, fileName }] = await Promise.all([import("@react-pdf/renderer"), buildPdf()]);
      saveFile(await pdf(file).toBlob(), fileName);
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
          1. Tell us what you need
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
          <Chat
            state={state}
            onChange={setState}
            formEdits={formEdits}
            onEditsSent={() => setFormEdits({})}
            onPendingChange={setAiPending}
          />
        </div>
        <div role="tabpanel" id="panel-form" aria-labelledby="tab-form" hidden={tab !== "form"}>
          {!name && <p className="text-sm text-slate-600">Tell the assistant which document you need first. Its fields will appear here.</p>}
          {name && aiPending && <p className="mb-3 text-sm text-slate-500">Waiting for the AI to reply before you can edit…</p>}
          {name && (
            <fieldset disabled={aiPending}>
              {isNda ? (
                <NdaForm data={state.nda} onChange={handleNdaChange} />
              ) : (
                current && (
                  <DocumentForm
                    key={current.spec.id}
                    spec={current.spec}
                    data={state.document}
                    onChange={(document) => handleDocumentChange(current.spec, document)}
                  />
                )
              )}
            </fieldset>
          )}
        </div>
      </section>

      <section aria-labelledby="preview-heading" className="min-w-0">
        <div className="sticky top-0 z-10 mb-4 flex flex-wrap items-center justify-between gap-3 bg-slate-50 py-2">
          <div>
            <h2 id="preview-heading" className="text-lg font-semibold text-slate-900">
              2. Review and download
            </h2>
            <p className="text-sm text-slate-600">
              Document: <span className="font-semibold text-slate-900">{name ?? "not chosen yet"}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownload}
            disabled={!missing || missing.length > 0 || download.status === "working"}
            className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500 disabled:cursor-not-allowed disabled:bg-slate-400"
          >
            {download.status === "working" ? "Preparing PDF…" : "Download PDF"}
          </button>
          <div className="w-full text-sm" aria-live="polite">
            {missing && missing.length > 0 && <p className="text-amber-800">To download, fill in: {missing.join(", ")}.</p>}
            {download.status === "error" && <p className="text-red-700">{download.message}</p>}
          </div>
        </div>
        {isNda && <NdaPreview coverPage={buildCoverPage(state.nda)} terms={ndaTerms} />}
        {current && <DocumentPreview cover={buildCover(current.spec, state.document)} terms={current.terms} />}
        {!name && (
          <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-sm text-slate-600">
            <p className="font-semibold text-slate-900">Your document will appear here.</p>
            <p className="mt-2">We can draft:</p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              {[NDA_NAME, ...documents.map((d) => d.spec.name)].map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
