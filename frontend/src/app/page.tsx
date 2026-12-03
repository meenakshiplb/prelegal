import { DocumentBuilder } from "@/components/DocumentBuilder";
import { loadDocuments } from "@/lib/documents/load";
import { loadStandardTerms } from "@/lib/nda/loadStandardTerms";

export default async function Home() {
  const [ndaTerms, documents] = await Promise.all([loadStandardTerms(), loadDocuments()]);

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-10 sm:px-6 lg:px-8">
      <header className="mb-8">
        <p className="text-sm font-semibold uppercase tracking-wide text-indigo-600">Prelegal</p>
        <h1 className="mt-1 text-3xl font-bold text-slate-900">Legal Agreement Creator</h1>
        <p className="mt-2 max-w-2xl text-slate-600">
          Tell our AI assistant what agreement you need, such as an NDA, a cloud service agreement or a pilot agreement.
          It asks the questions, or you can edit the fields yourself, and the document is completed as you go. Documents use
          Common Paper&apos;s standard terms. Download it as a PDF ready to sign.
        </p>
      </header>
      <DocumentBuilder ndaTerms={ndaTerms} documents={documents} />
    </main>
  );
}
