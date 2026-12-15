
import mediapipe as mp
import numpy as np
import math

from pathlib import Path


class FaceLandmarkDetector:
    def __init__(
        self,
        model_path="models/pretrained/face_landmarker.task",
        min_detection_confidence=0.5,
        min_presence_confidence=0.5,
        min_tracking_confidence=0.5
    ):
        if not Path(model_path).is_file():
            raise FileNotFoundError(
                f"Model not found: {model_path}"
            )

        BaseOptions = mp.tasks.BaseOptions
        FaceLandmarker = mp.tasks.vision.FaceLandmarker
        FaceLandmarkerOptions = (
            mp.tasks.vision.FaceLandmarkerOptions
        )

        options = FaceLandmarkerOptions(
            base_options=BaseOptions(
                model_asset_path=str(model_path),
                delegate=BaseOptions.Delegate.CPU
            ),

            running_mode=mp.tasks.vision.RunningMode.VIDEO,

            num_faces=1,

            min_face_detection_confidence=(
                min_detection_confidence
            ),

            min_face_presence_confidence=(
                min_presence_confidence
            ),

            min_tracking_confidence=(
                min_tracking_confidence
            ),

            output_face_blendshapes=False,

            output_facial_transformation_matrixes=False
        )

        self.detector = (
            FaceLandmarker.create_from_options(options)
        )

        self.last_timestamp_ms = -1

    def detect(self, rgb_frame, timestamp):
        height, width = rgb_frame.shape[:2]

        # Convert seconds to milliseconds
        if not math.isfinite(timestamp) or timestamp < 0:
            raise ValueError("Invalid frame timestamp")

        timestamp_ms = max(
            round(timestamp * 1000),
            self.last_timestamp_ms + 1
        )

        self.last_timestamp_ms = timestamp_ms

        # Convert NumPy array to MediaPipe image
        mp_image = mp.Image(
            image_format=mp.ImageFormat.SRGB,
            data=np.ascontiguousarray(rgb_frame)
        )

        # Run inference
        result = self.detector.detect_for_video(
            mp_image,
            timestamp_ms
        )

        if not result.face_landmarks:
            return {
                "face_detected": False,
                "num_landmarks": 0,
                "landmarks_normalized": None,
                "landmarks_pixel": None,
                "bounding_box": None,
                "face_area_ratio": 0.0,
                "timestamp_ms": timestamp_ms
            }

        face_landmarks = result.face_landmarks[0]

        # Normalized x, y, z coordinates
        normalized = np.array([
            [landmark.x, landmark.y, landmark.z]
            for landmark in face_landmarks
        ], dtype=np.float32)

        # Convert x and y to pixel coordinates
        pixels = normalized[:, :2].copy()

        pixels[:, 0] *= width
        pixels[:, 1] *= height

        # Bounding box derived from landmarks
        x_min = int(np.floor(pixels[:, 0].min()))
        y_min = int(np.floor(pixels[:, 1].min()))

        x_max = int(np.ceil(pixels[:, 0].max()))
        y_max = int(np.ceil(pixels[:, 1].max()))

        # Clip bounding box to image boundaries
        x_min = int(np.clip(x_min, 0, width - 1))
        y_min = int(np.clip(y_min, 0, height - 1))

        x_max = int(np.clip(x_max, 0, width))
        y_max = int(np.clip(y_max, 0, height))

        bbox = (
            x_min,
            y_min,
            x_max,
            y_max
        )

        face_area = (
            max(0, x_max - x_min)
            * max(0, y_max - y_min)
        )

        face_area_ratio = (
            face_area / (width * height)
        )

        return {
            "face_detected": True,
            "num_landmarks": len(normalized),
            "landmarks_normalized": normalized,
            "landmarks_pixel": pixels,
            "bounding_box": bbox,
            "face_area_ratio": face_area_ratio,
            "timestamp_ms": timestamp_ms
        }

    def close(self):
        self.detector.close()
