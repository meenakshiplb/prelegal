import { readFile } from "node:fs/promises";
import path from "node:path";
import { parseStandardTerms } from "./standardTerms";
import type { StandardTerms } from "./types";

/**
 * Reads the Mutual NDA standard terms from the repository's templates/
 * directory (one level above this Next.js app) so the template stays the
 * single source of truth. Server-only; runs at build time in the static export.
 */
export async function loadStandardTerms(): Promise<StandardTerms> {
  const file = path.join(process.cwd(), "..", "templates", "mutual-nda.md");
  return parseStandardTerms(await readFile(file, "utf8"));
}
