# Ambulance First API. Build: docker build -t af-api backend/   Run: see deploy/docker-compose.yml
FROM python:3.13-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app ./app
COPY scripts ./scripts
COPY migrations ./migrations
RUN useradd --create-home af && mkdir -p /app/storage && chown af /app/storage
USER af
EXPOSE 8000
# One worker per CPU core given to the container (WEB_CONCURRENCY).
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers ${WEB_CONCURRENCY:-2} --no-server-header --proxy-headers --forwarded-allow-ips='*'"]
HEALTHCHECK --interval=15s --timeout=3s CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health')"
