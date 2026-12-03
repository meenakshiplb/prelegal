import path from "node:path";
import { defineConfig } from "vitest/config";

// Matches the "@/*" path alias in tsconfig.json.
export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
});
