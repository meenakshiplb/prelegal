# Stage 1: build the static frontend. templates/ is read at build time.
FROM node:24-slim AS frontend
WORKDIR /src/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY templates /src/templates
COPY frontend ./
RUN npm run build

# Stage 2: Python API serving the exported frontend.
FROM python:3.14-slim
COPY --from=ghcr.io/astral-sh/uv:0.13 /uv /bin/uv
WORKDIR /app
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_NO_DEV=1 \
    DATABASE_PATH=/app/data/prelegal.db STATIC_DIR=/app/static TEMPLATES_DIR=/app/templates
COPY backend/pyproject.toml backend/uv.lock ./
RUN uv sync --locked --no-install-project
COPY backend/app ./app
COPY templates ./templates
COPY catalog.json ./
COPY --from=frontend /src/frontend/out ./static
EXPOSE 8000
CMD ["uv", "run", "--no-sync", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
