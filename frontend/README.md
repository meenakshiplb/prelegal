# Prelegal frontend: Mutual NDA Creator

A Next.js app where a user fills in the key details of a Mutual Non-Disclosure
Agreement, sees the completed agreement as they type, and downloads it as a PDF.
It uses the Common Paper Mutual NDA (Version 1.0), CC BY 4.0.

## Running it

Requires Node.js 20.9 or later (developed on Node 24).

```bash
npm install
npm run dev        # http://localhost:3000
```

Other scripts:

| Script              | What it does                                  |
| ------------------- | --------------------------------------------- |
| `npm test`          | Unit tests (Vitest)                           |
| `npm run typecheck` | Generates Next.js route types, then runs `tsc` |
| `npm run lint`      | ESLint                                        |
| `npm run build`     | Production build                              |

## How it works

- `src/app/page.tsx` reads the standard terms from `../templates/mutual-nda.md`
  on the server (cached, so the page is prerendered as static HTML). The
  template in the repository's `templates/` directory is the single source of
  truth, so the app must run from a checkout that includes that directory.
- `src/lib/nda/` holds the plain TypeScript logic, shared by the on-screen
  preview and the PDF:
  - `standardTerms.ts` parses the template's markdown into numbered clauses.
  - `coverPage.ts` turns the form answers into the filled-in cover page, and
    validates which required fields are still missing.
- `src/components/NdaBuilder.tsx` holds the form state and renders the form
  (`NdaForm`) beside a live preview (`NdaPreview`).
- `src/components/pdf/NdaPdfDocument.tsx` lays out the PDF with
  `@react-pdf/renderer`. The renderer is loaded only when the user clicks
  **Download PDF**, and the PDF is generated in the browser: nothing the user
  types is sent to a server.

The standard terms are kept word for word; the user's answers go on the cover
page, which the standard terms refer to (for example "the Purpose").
