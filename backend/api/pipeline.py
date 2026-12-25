"""Satu gambar masuk, satu keputusan keluar.

Langkah dan parameternya sama dengan cv_engine/main_stage12_live.py. Kalau salah satu
diubah, ubah juga yang lain, karena model dilatih dengan pengaturan ini.
"""
import threading

import numpy as np

from api import config
from src.detection.face_landmarker import FaceLandmarkDetector
from src.detection.object_detector import ObjectCache, ObjectDetector, object_features
from src.features.eye_features import EyeFeatureExtractor
from src.features.feature_fusion import feature_row
from src.features.head_pose import HeadPoseEstimator
from src.features.ml_classifier import load_bundle, predict_row
from src.features.motion_features import MotionExtractor
from src.features.temporal_analysis import TemporalAnalyzer, TemporalConfig
from src.preprocessing.frame_sampler import FrameSampler
from src.preprocessing.preprocessor import ImagePreprocessor

THRESHOLD = 0.60
OBJECT_FPS = 2.0
OBJECT_CONF = 0.25
OBJECT_IMGSZ = 640
MAX_GAP_S = 0.35
LOW_EAR = 0.18
EYE_KEYS = ("ear_valid", "iris_valid", "ear", "iris_h", "iris_v", "width_px")
EYE_SUMMARY_KEYS = ("ear_mean", "iris_h_mean", "iris_v_mean", "both_ear_valid", "both_iris_valid")
QUALITY_KEYS = ("brightness", "contrast", "sharpness", "dark_ratio", "bright_ratio", "quality_warning")
TRAINED_WITH = dict(mode="original", object_target_fps=OBJECT_FPS, object_conf=OBJECT_CONF,
                    object_imgsz=float(OBJECT_IMGSZ), lk_enabled=1.0, motion_max_gap_s=MAX_GAP_S)


class SharedModels:
    """Dimuat sekali saat server menyala, dipakai bersama semua sesi."""

    def __init__(self):
        missing = [str(p) for p in (config.FACE_MODEL, config.OBJECT_MODEL, config.CLASSIFIER) if not p.is_file()]
        if missing:
            raise RuntimeError("File model belum ada:\n  " + "\n  ".join(missing))
        self.bundle = load_bundle(config.CLASSIFIER)
        if self.bundle["name"] == "svm":
            raise RuntimeError("API membutuhkan model dengan keluaran probabilitas, bukan SVM")
        trained = self.bundle.get("configuration")
        if trained is not None and trained != TRAINED_WITH:
            raise RuntimeError("Pengaturan ekstraksi berbeda dari saat model dilatih")
        self.objects = ObjectDetector(str(config.OBJECT_MODEL), OBJECT_CONF, OBJECT_IMGSZ, "cpu")
        self.lock = threading.Lock()
        self.detect_objects(np.zeros((360, 640, 3), dtype=np.uint8))  # pemanasan

    def detect_objects(self, frame):
        with self.lock:
            return self.objects.detect(frame)


class CvPipeline:
    """Menyimpan riwayat satu sesi. Selalu dipanggil dari thread yang sama."""

    def __init__(self, models):
        self.models = models
        self.preprocessor = ImagePreprocessor(target_width=640, enhancement_mode="original")
        self.face = FaceLandmarkDetector(model_path=str(config.FACE_MODEL))
        self.pose = HeadPoseEstimator()
        self.eyes = EyeFeatureExtractor(low_ear=LOW_EAR)
        self.motion = MotionExtractor(max_gap=MAX_GAP_S, use_lk=True)
        self.object_sampler = FrameSampler(target_fps=OBJECT_FPS)
        self.object_cache = ObjectCache(1.5 / OBJECT_FPS)
        self.temporal = TemporalAnalyzer(TemporalConfig(
            method="hysteresis", threshold=THRESHOLD, exit_threshold=max(0.0, THRESHOLD - 0.05), max_gap_s=MAX_GAP_S))

    def reset_history(self):
        """Dipanggil setelah jeda, supaya gambar sebelum dan sesudah jeda tidak dibandingkan."""
        self.temporal.reset()
        self.motion.reset()
        self.object_cache.clear()
        self.object_sampler.reset()

    def process(self, frame_bgr, t):
        image = self.preprocessor.process(frame_bgr)
        shape = image["enhanced"].shape
        face = self.face.detect(image["rgb_frame"], t)
        pose = self.pose.estimate(face, shape)
        eyes = self.eyes.extract(face, shape)
        if self.object_sampler.should_process(t):
            self.object_cache.update(t, self.models.detect_objects(image["original"]))
        object_status, object_age, boxes = self.object_cache.get(t)
        motion, _ = self.motion.extract(image["original"], face, pose, eyes, t)

        row = {"face_detected": int(face["face_detected"]), "face_area_ratio": face["face_area_ratio"],
               "pose_valid": int(pose["valid"]), "normalized_error": pose["normalized_error"],
               "object_status": object_status, "object_age_s": object_age}
        row.update(zip(("pitch", "yaw", "roll"), pose["raw_angles"] if pose["valid"] else (None,) * 3))
        for side in ("right", "left"):
            row.update({f"{side}_{key}": eyes[side][key] for key in EYE_KEYS})
        row.update({key: eyes[key] for key in EYE_SUMMARY_KEYS})
        row.update({key: image["quality_before"][key] for key in QUALITY_KEYS})
        row.update(object_features(boxes))
        row.update(motion)

        decision = predict_row(feature_row(row), self.models.bundle, THRESHOLD)
        return {**decision, **self.temporal.update(t, decision)}

    def close(self):
        self.face.close()
