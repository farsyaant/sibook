# Server kamera SIBOOK. Python 3.9 karena model dan requirements diuji di versi ini.
FROM python:3.9-slim-bookworm

# Dibutuhkan OpenCV dan MediaPipe
RUN apt-get update \
 && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 libegl1 libgles2 \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY cv_engine/requirements.txt cv_engine/
COPY api/requirements.txt api/
# Indeks tambahan ini berisi PyTorch versi CPU, jauh lebih kecil daripada versi GPU.
# --no-compile: satu file tes bawaan MediaPipe gagal dikompilasi di Python 3.9.
RUN pip install --no-cache-dir --no-compile --extra-index-url https://download.pytorch.org/whl/cpu \
    -r cv_engine/requirements.txt -r api/requirements.txt

COPY cv_engine/src cv_engine/src
COPY cv_engine/config cv_engine/config
COPY api api

RUN useradd --create-home sibook
USER sibook
CMD ["python", "-m", "uvicorn", "api.main:app", "--host", "0.0.0.0", "--port", "8000"]
