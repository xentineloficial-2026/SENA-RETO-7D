# Imagen de producción de Bienestar al Aprendiz: un solo servicio que sirve la API FastAPI
# y la aplicación web compilada (React) en la misma URL. La usa render.yaml.
# Imágenes base oficiales de Docker Hub, descargadas del espejo público de Google (mirror.gcr.io)
# para no depender del límite de descargas anónimas de Docker Hub.

# --- 1. Compilar el frontend -------------------------------------------------------------
FROM mirror.gcr.io/library/node:22-slim AS frontend
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
# Sin VITE_API_URL la interfaz llama a /api en su mismo dominio; sin VITE_SUPABASE_* usa el
# inicio de sesión y los eventos en tiempo real de la propia API (modo local).
RUN npm run build

# --- 2. API + archivos estáticos -----------------------------------------------------------
FROM mirror.gcr.io/library/python:3.13-slim
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    FRONTEND_DIST=/app/frontend/dist
WORKDIR /app/backend
COPY backend/requirements.txt ./
RUN pip install -r requirements.txt
COPY backend/app ./app
COPY --from=frontend /app/frontend/dist /app/frontend/dist
RUN useradd --create-home --uid 10001 bienestar && chown -R bienestar /app
USER bienestar
EXPOSE 10000
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-10000} --proxy-headers --forwarded-allow-ips='*'"]
