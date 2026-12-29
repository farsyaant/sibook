"""Pengaturan API. Semua path dihitung dari lokasi file, jadi server boleh dijalankan dari folder mana pun."""
import os
import sys
from pathlib import Path

ENGINE_DIR = Path(__file__).resolve().parents[1] / "cv_engine"
if str(ENGINE_DIR) not in sys.path:
    sys.path.insert(0, str(ENGINE_DIR))  # supaya "from src..." milik cv_engine bisa diimpor

FACE_MODEL = ENGINE_DIR / "models/pretrained/face_landmarker.task"
OBJECT_MODEL = ENGINE_DIR / "models/pretrained/yolo11n.pt"
CLASSIFIER = ENGINE_DIR / "outputs/stage10_pilot_v1/selected_model.joblib"

ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "SIBOOK_ALLOWED_ORIGINS",
        "http://localhost:3000,http://127.0.0.1:3000",
    ).split(",")
    if origin.strip()
]

# Harus sama dengan warn_uncertain_s dan warn_absent_s di tabel app_settings.
WARN_NOT_READING_S = float(os.getenv("SIBOOK_WARN_NOT_READING_S", "60"))
WARN_ABSENT_S = float(os.getenv("SIBOOK_WARN_ABSENT_S", "30"))

NO_FRAME_S = 1.0  # tanpa gambar selama ini, pengguna dianggap ABSENT
MIN_FRAME_INTERVAL_S = 0.06  # membuang gambar yang datang terlalu rapat
MAX_FRAME_BYTES = 1_000_000
MAX_SESSIONS = int(os.getenv("SIBOOK_MAX_SESSIONS", "4"))
AUTH_TIMEOUT_S = 10
SAVE_EVERY_S = 10.0  # durasi yang bisa hilang jika server mati mendadak


def supabase_keys():
    names = ("SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SECRET_KEY")
    missing = [name for name in names if not os.getenv(name)]
    if missing:
        raise RuntimeError(f"{', '.join(missing)} belum diisi. Lihat api/.env.example, lalu jalankan dengan --env-file api/.env")
    return [os.environ[name] for name in names]
