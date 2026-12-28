# syntax=docker/dockerfile:1.7

FROM python:3.12-slim AS builder

ARG INSTALL_PG=false
ARG INSTALL_CLOUD=false
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    UV_LINK_MODE=copy

COPY --from=ghcr.io/astral-sh/uv:0.6.14 /uv /usr/local/bin/uv

WORKDIR /app

COPY pyproject.toml ./
COPY src ./src
COPY schemas ./schemas
COPY services ./services
COPY core ./core
COPY providers ./providers

RUN uv venv /app/.venv && \
    if [ "$INSTALL_PG" = "true" ]; then \
      uv pip install --python /app/.venv/bin/python --no-cache ".[pg]"; \
    else \
      uv pip install --python /app/.venv/bin/python --no-cache "."; \
    fi

RUN if [ "$INSTALL_CLOUD" = "true" ]; then \
      uv pip install --python /app/.venv/bin/python --no-cache ".[cloud]"; \
    fi

FROM python:3.12-slim AS runtime

RUN apt-get update && apt-get install -y --no-install-recommends \
      libfreetype6 \
      libgl1 \
      libglib2.0-0 \
      libjpeg62-turbo \
      libwebp7 \
      zlib1g \
    && rm -rf /var/lib/apt/lists/*

RUN groupadd --system --gid 10001 akshara && \
    useradd --system --uid 10001 --gid akshara --home-dir /app --create-home akshara

WORKDIR /app

COPY --from=builder --chown=akshara:akshara /app/.venv /app/.venv
COPY --from=builder --chown=akshara:akshara /app/src /app/src
COPY --from=builder --chown=akshara:akshara /app/schemas /app/schemas
COPY --from=builder --chown=akshara:akshara /app/services /app/services
COPY --from=builder --chown=akshara:akshara /app/core /app/core
COPY --from=builder --chown=akshara:akshara /app/providers /app/providers
COPY --chown=akshara:akshara web_dist /app/web

RUN mkdir -p /app/data && chown -R akshara:akshara /app/data

ENV PATH="/app/.venv/bin:$PATH" \
    PYTHONPATH="/app:/app/src" \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    AKSHARA_STORAGE_DIR="/app/data" \
    AKSHARA_WEB_DIST_DIR="/app/web" \
    PORT="8000"

USER akshara

VOLUME ["/app/data"]
EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD python -c "import os, urllib.request; port = os.environ.get('PORT', '8000'); urllib.request.urlopen(f'http://127.0.0.1:{port}/health', timeout=3).read()"

CMD ["sh", "-c", "exec uvicorn akshara_api.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
