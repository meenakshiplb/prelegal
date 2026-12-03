import { readFile } from "node:fs/promises";
import path from "node:path";
import { parseTemplate } from "./terms";
import type { DocumentSpec, SupportedDocument } from "./types";

/**
 * Reads the supported documents from the repository's templates/ directory:
 * the fields from fields.json and each document's standard terms. Server-only;
 * runs at build time in the static export.
 */
export async function loadDocuments(): Promise<SupportedDocument[]> {
  const dir = path.join(process.cwd(), "..", "templates");
  const { documents } = JSON.parse(await readFile(path.join(dir, "fields.json"), "utf8")) as { documents: DocumentSpec[] };
  return Promise.all(
    documents.map(async (spec) => ({ spec, terms: parseTemplate(await readFile(path.join(dir, spec.template), "utf8")) })),
  );
}
