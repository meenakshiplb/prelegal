import { renderToBuffer } from "@react-pdf/renderer";
import { describe, expect, it } from "vitest";
import { buildCover, emptyDocument } from "@/lib/documents/cover";
import { loadDocuments } from "@/lib/documents/load";
import { buildCoverPage, defaultFormData } from "@/lib/nda/coverPage";
import { loadStandardTerms } from "@/lib/nda/loadStandardTerms";
import { DocumentPdf } from "./DocumentPdf";
import { NdaPdfDocument } from "./NdaPdfDocument";

const isPdf = (buffer: Buffer) => buffer.subarray(0, 5).toString() === "%PDF-";

describe("PDF rendering", () => {
  it("renders every supported document", async () => {
    for (const { spec, terms } of await loadDocuments()) {
      const fields = spec.sections.flatMap((s) => s.fields);
      const data = {
        ...emptyDocument("Acme Inc", "Globex LLC"),
        terms: Object.fromEntries(fields.map((f) => [f.key, f.type === "date" ? "2027-01-04" : `Sample ${f.label}`])),
      };
      const buffer = await renderToBuffer(<DocumentPdf cover={buildCover(spec, data)} terms={terms} />);
      expect(isPdf(buffer), spec.id).toBe(true);
    }
  }, 60_000);

  it("renders the Mutual NDA", async () => {
    const buffer = await renderToBuffer(<NdaPdfDocument coverPage={buildCoverPage(defaultFormData())} terms={await loadStandardTerms()} />);
    expect(isPdf(buffer)).toBe(true);
  }, 30_000);
});
