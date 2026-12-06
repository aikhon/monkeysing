# One image: the built frontend is served by the backend from STATIC_DIR, /api/* next to it.

FROM node:22-alpine AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

FROM python:3.12-slim
# read-only root fs in compose: no .pyc writes, logs straight to stdout
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    STATIC_DIR=/srv/static
WORKDIR /srv
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/app/ app/
COPY --from=web /web/dist/ static/
RUN useradd --uid 10001 --no-create-home --shell /usr/sbin/nologin appuser
USER appuser
EXPOSE 8000
# only cloudflared on the compose network talks to it, so its X-Forwarded-* can be trusted
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers", "--forwarded-allow-ips", "*"]
