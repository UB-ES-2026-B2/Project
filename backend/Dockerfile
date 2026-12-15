# syntax=docker/dockerfile:1
# Imagen del backend. Multi-stage y multi-arquitectura: en producción se construye
# para linux/arm64 (EC2 t4g); en local, para la arquitectura de cada uno.

# --- builder: instala las dependencias en un venv ---
FROM python:3.12-slim AS builder

ENV PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

RUN python -m venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"

WORKDIR /build
# Solo pyproject.toml: la capa de dependencias se reutiliza mientras no cambien,
# aunque cambie el código.
COPY pyproject.toml .
# pip se desinstala al final: no hace falta para ejecutar la app y no debe acabar en el runtime.
RUN python -c "import tomllib; print('\n'.join(tomllib.load(open('pyproject.toml', 'rb'))['project']['dependencies']))" > requirements.txt \
    && pip install -r requirements.txt \
    && pip uninstall -y pip

# --- runtime ---
FROM python:3.12-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PATH="/opt/venv/bin:$PATH"

# Parches de seguridad de Debian publicados después de la imagen base, y sin pip:
# la app no lo usa en ejecución y sus vulnerabilidades hacían fallar Trivy.
# APT_REFRESH lo pasan CI y el despliegue con la fecha del día. Si no cambiara,
# Docker reutilizaría esta capa de la caché con los paquetes de cuando se creó
# (así se quedó openssl 3.5.9 y Trivy falló aunque Debian ya tenía el parche).
ARG APT_REFRESH=manual
RUN echo "Parches de Debian a fecha de: $APT_REFRESH" \
    && apt-get update \
    && apt-get upgrade -y --no-install-recommends \
    && rm -rf /var/lib/apt/lists/* \
    && python -m pip uninstall -y pip \
    && useradd --create-home --uid 1000 app

COPY --from=builder /opt/venv /opt/venv
COPY --chmod=755 docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh

WORKDIR /app
COPY --chown=app:app . .

USER app
EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=3)" || exit 1

# El entrypoint ejecuta `alembic upgrade head` y después el CMD.
ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers", "--forwarded-allow-ips", "*"]
