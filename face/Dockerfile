FROM python:3.11-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
      build-essential curl libgl1 libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# Modelleri imaj oluşturulurken indir, konteyner açılışta beklemesin
ARG FACE_BACKEND=insightface
ENV FACE_BACKEND=${FACE_BACKEND} MODELS_DIR=/models INSIGHTFACE_HOME=/models/insightface
RUN if [ "$FACE_BACKEND" = "sface" ]; then sh download_models.sh; \
    else python -c "from insightface.app import FaceAnalysis; FaceAnalysis(name='buffalo_l', root='/models/insightface', allowed_modules=['detection','recognition']).prepare(ctx_id=-1)"; fi

EXPOSE 8000
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"]
