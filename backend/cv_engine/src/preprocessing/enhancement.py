
import cv2
import numpy as np


class ImageEnhancer:
    def __init__(self):
        self.clahe_operator = cv2.createCLAHE(
            clipLimit=2.0,
            tileGridSize=(8, 8)
        )

    def clahe(self, frame):
        # Convert BGR to LAB
        lab = cv2.cvtColor(
            frame,
            cv2.COLOR_BGR2LAB
        )

        l, a, b = cv2.split(lab)

        # Enhance lightness only
        l = self.clahe_operator.apply(l)

        enhanced_lab = cv2.merge((l, a, b))

        return cv2.cvtColor(
            enhanced_lab,
            cv2.COLOR_LAB2BGR
        )

    def gamma_correction(self, frame, gamma=1.5):
        if gamma <= 0:
            raise ValueError("Gamma must be positive")

        inverse_gamma = 1.0 / gamma

        lookup_table = np.array([
            ((i / 255.0) ** inverse_gamma) * 255
            for i in range(256)
        ]).astype("uint8")

        return cv2.LUT(frame, lookup_table)

    def adaptive(self, frame, quality):
        brightness = quality["brightness_status"]
        contrast = quality["contrast_status"]

        if brightness == "TOO_DARK":
            return (
                self.gamma_correction(frame, 1.5),
                "GAMMA_1.5"
            )

        if brightness == "TOO_BRIGHT":
            return (
                self.gamma_correction(frame, 0.7),
                "GAMMA_0.7"
            )

        if contrast == "LOW_CONTRAST":
            return self.clahe(frame), "CLAHE"

        return frame.copy(), "NONE"

    def apply(self, frame, mode, quality):
        mode = mode.lower()

        if mode == "original":
            return frame.copy(), "NONE"

        if mode == "clahe":
            return self.clahe(frame), "CLAHE"

        if mode == "gamma":
            return (
                self.gamma_correction(frame, 1.5),
                "GAMMA_1.5"
            )

        if mode == "adaptive":
            return self.adaptive(frame, quality)

        raise ValueError(f"Unknown mode: {mode}")
