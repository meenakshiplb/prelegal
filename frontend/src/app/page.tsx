import { NdaBuilder } from "@/components/NdaBuilder";
import { loadStandardTerms } from "@/lib/nda/loadStandardTerms";

export default async function Home() {
  const terms = await loadStandardTerms();

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-10 sm:px-6 lg:px-8">
      <header className="mb-8">
        <p className="text-sm font-semibold uppercase tracking-wide text-indigo-600">Prelegal</p>
        <h1 className="mt-1 text-3xl font-bold text-slate-900">Mutual NDA Creator</h1>
        <p className="mt-2 max-w-2xl text-slate-600">
          Chat with our AI assistant, or edit the fields yourself, and your Mutual Non-Disclosure Agreement is completed as you go.
          It uses the Common Paper Mutual NDA (Version 1.0). Download it as a PDF ready to sign.
        </p>
      </header>
      <NdaBuilder terms={terms} />
    </main>
  );
}
