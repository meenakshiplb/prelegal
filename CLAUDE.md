# Prelegal Project

## Overview

This is a SaaS product to allow users to draft legal agreements based on templates in the templates directory.
The user can carry out AI chat in order to establish what document they want and how to fill in the fields.
The available documents are covered in the catalog.json file in the project root, included here:

@catalog.json

The current implementation supports only the Mutual NDA, via AI chat plus an editable form. See Implementation Status below.

## Development process

When instructed to build a feature:
1. Use your Atlassian tools to read the feature instructions from Jira
2. Develop the feature - do not skip any step from the feature-dev 7 step process
3. Thoroughly test the feature with unit tests and integration tests and fix any issues
4. Submit a PR using your github tools

## AI design

When writing code to make calls to LLMs, use your Cerebras skill to use LiteLLM via OpenRouter to the `openrouter/openai/gpt-oss-120b` model with Cerebras as the inference provider. You should use Structured Outputs so that you can interpret the results and populate fields in the legal document.

There is an OPENROUTER_API_KEY in the .env file in the project root.

## Technical design

The entire project should be packaged into a Docker container.  
The backend should be in backend/ and be a uv project, using FastAPI.  
The frontend should be in frontend/  
The database should use SQLite and be created from scratch each time the Docker container is brought up, allowing for a users table with sign up and sign in.  
Consider statically building the frontend and serving it via FastAPI, if that will work.  
There should be scripts in scripts/ for:  
```bash
# Mac
scripts/start-mac.sh    # Start
scripts/stop-mac.sh     # Stop

# Linux
scripts/start-linux.sh
scripts/stop-linux.sh

# Windows
scripts/start-windows.ps1
scripts/stop-windows.ps1
```
Backend available at http://localhost:8000

## Color Scheme
- Accent Yellow: `#ecad0a`
- Blue Primary: `#209dd7`
- Purple Secondary: `#753991` (submit buttons)
- Dark Navy: `#032147` (headings)
- Gray Text: `#888888`

## Implementation Status

### Completed
- KAN-5: Common Paper templates in `templates/` and `catalog.json`
- KAN-6: Mutual NDA prototype (Next.js): manual form, live preview, PDF download
- KAN-7: V1 foundation
  - `backend/`: uv project, Python 3.14, FastAPI, stdlib `sqlite3` (no ORM)
  - SQLite `users` table; DB file deleted and recreated on every app start
  - Auth API: bcrypt password hashing, JWT session in HttpOnly cookie `prelegal_session`
  - Frontend is a Next.js static export (`output: "export"`), served by FastAPI from `STATIC_DIR`. `cacheComponents` / `"use cache"` are off because Next.js does not allow them in export mode
  - Multi-stage `Dockerfile` (Node build, then Python + uv) and start/stop scripts in `scripts/`
  - Tests: `cd backend && uv run pytest`; `cd frontend && npm test`

### Completed (PL-5 / KAN-8)
- AI chat interface for NDA creation; the manual form is kept alongside it in an "Edit fields" tab
- Uses LiteLLM via OpenRouter with Cerebras inference (gpt-oss-120b model)
- Structured outputs for reliable field extraction from conversation
- Live preview updates as AI extracts fields from chat
- AI greets user, asks questions conversationally, and confirms when complete
- Download button appears when all required fields are gathered
- Stateless: the browser sends the full history and current fields each turn; no sign-in required
- The AI returns only changed fields (`app/nda.py` merges them). Form edits are sent to the AI as an
  "(Edited in the form: ...)" message, because without it the model restates older values and undoes the edit
- Fields start empty; the form is locked while the AI replies
- The AI keeps asking until every required field is answered: the backend passes it the missing list and, if a
  reply asks nothing while answers are missing, appends a question (`finish_reply` in `app/chat.py`)

### Planned (PL-6)
- Support for all 11 document types from catalog.json
- AI detects document type from user requests and routes accordingly
- Dedicated preview/PDF components for Mutual NDA, Cloud Service Agreement, Pilot Agreement
- Generic preview/PDF components for remaining document types (Design Partner, SLA, Professional Services, Partnership, Software License, DPA, BAA, AI Addendum)
- Auto-focus chat input after sending messages
- AI always asks follow-on questions when more information is needed

### Planned (PL-7)
- Functional user authentication with JWT tokens in HttpOnly cookies
- User signup and signin with email/password (bcrypt password hashing)
- Document persistence - users can save documents to their account
- My Documents modal to view, load, and delete saved documents
- User menu with sign out functionality
- New Document button to start fresh
- Auth context for managing user state across the app
- Protected document save/load endpoints

### Current API Endpoints
- `GET /api/health` - Health check
- `POST /api/auth/signup` - Create account and sign in (201, 409 if email exists)
- `POST /api/auth/signin` - Sign in and receive session cookie (401 on bad credentials)
- `POST /api/auth/signout` - Clear session cookie (204)
- `GET /api/auth/me` - Current user (401 if not signed in)
- `GET /api/chat/greeting` - Fixed opening message from the AI
- `POST /api/chat/message` - `{messages, fields}` in, `{reply, fields}` out (502 if the AI call fails)
- `/docs` - FastAPI interactive API docs

### Config (environment variables)
`OPENROUTER_API_KEY` (from `.env`), `DATABASE_PATH`, `STATIC_DIR`, `JWT_SECRET` (random per process if unset), `TOKEN_TTL_MINUTES` (default 1440), `SECURE_COOKIES` (default false)
