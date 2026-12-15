
import cv2
import numpy as np


class ImageQualityChecker:
    def __init__(
        self,
        dark_threshold=60,
        bright_threshold=200,
        blur_threshold=100,
        contrast_threshold=30
    ):
        self.dark_threshold = dark_threshold
        self.bright_threshold = bright_threshold
        self.blur_threshold = blur_threshold
        self.contrast_threshold = contrast_threshold

    def assess(self, frame):
        gray = cv2.cvtColor(
            frame,
            cv2.COLOR_BGR2GRAY
        )

        # 1. Brightness
        brightness = float(np.mean(gray))

        # 2. Contrast
        contrast = float(np.std(gray))

        # 3. Blur / sharpness
        sharpness = float(
            cv2.Laplacian(
                gray,
                cv2.CV_64F
            ).var()
        )

        # 4. Exposure ratios
        dark_ratio = float(
            np.mean(gray <= 15)
        )

        bright_ratio = float(
            np.mean(gray >= 240)
        )

        # Brightness status
        if brightness < self.dark_threshold:
            brightness_status = "TOO_DARK"
        elif brightness > self.bright_threshold:
            brightness_status = "TOO_BRIGHT"
        else:
            brightness_status = "NORMAL"

        # Contrast status
        contrast_status = (
            "LOW_CONTRAST"
            if contrast < self.contrast_threshold
            else "NORMAL"
        )

        # Blur status
        blur_status = (
            "BLURRY"
            if sharpness < self.blur_threshold
            else "ACCEPTABLE"
        )

        return {
            "brightness": brightness,
            "contrast": contrast,
            "sharpness": sharpness,

            "dark_ratio": dark_ratio,
            "bright_ratio": bright_ratio,

            "brightness_status": brightness_status,
            "contrast_status": contrast_status,
            "blur_status": blur_status,

            "quality_warning": (
                brightness_status != "NORMAL"
                or contrast_status != "NORMAL"
                or blur_status == "BLURRY"
            )
        }
