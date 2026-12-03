# prelegal
A platform for drafting common legal agreements. An AI chat works out which Common Paper agreement you need
(all 11 documents in `catalog.json` are supported), asks for the details and produces a PDF.

## Status

🚧 **In progress.** This project is under active development and is expected to be completed within one week, by **9 December 2026**.

## Running

Requires Docker and a `.env` file in the project root (see `CLAUDE.md`).

```bash
scripts/start-mac.sh     # or start-linux.sh / start-windows.ps1
scripts/stop-mac.sh      # or stop-linux.sh  / stop-windows.ps1
```

The app runs at http://localhost:8000. The SQLite database is recreated on every start.

## Development

- Backend (`backend/`, FastAPI + uv): `uv run uvicorn app.main:app --reload`, tests with `uv run pytest`
- Both read `templates/` (standard terms and `fields.json`, the fields per document) and `catalog.json`
- Frontend (`frontend/`, Next.js static export): `npm run dev`, tests with `npm test`, build with `npm run build`
- The frontend calls the API on the same origin, so test the full app through FastAPI: `npm run build`, then
  run the backend with `uv run --env-file ../.env uvicorn app.main:app` and open http://localhost:8000
