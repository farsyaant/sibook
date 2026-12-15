
import cv2

from src.preprocessing.quality_check import (
    ImageQualityChecker
)

from src.preprocessing.enhancement import (
    ImageEnhancer
)


class ImagePreprocessor:
    def __init__(
        self,
        target_width=640,
        enhancement_mode="original"
    ):
        self.target_width = target_width
        self.enhancement_mode = enhancement_mode

        self.quality_checker = ImageQualityChecker()
        self.enhancer = ImageEnhancer()

    def resize(self, frame):
        height, width = frame.shape[:2]

        # Avoid unnecessary upsampling
        if width <= self.target_width:
            return frame.copy()

        scale = self.target_width / width

        new_width = self.target_width
        new_height = max(
            1,
            round(height * scale)
        )

        return cv2.resize(
            frame,
            (new_width, new_height),
            interpolation=cv2.INTER_AREA
        )

    def process(self, frame):
        # 1. Resize
        original = self.resize(frame)

        # 2. Assess original image quality
        quality_before = (
            self.quality_checker.assess(original)
        )

        # 3. Image enhancement
        enhanced, method = self.enhancer.apply(
            original,
            self.enhancement_mode,
            quality_before
        )

        # 4. Assess enhanced image quality
        quality_after = (
            self.quality_checker.assess(enhanced)
        )

        # 5. BGR to RGB for MediaPipe
        rgb_frame = cv2.cvtColor(
            enhanced,
            cv2.COLOR_BGR2RGB
        )

        return {
            "original": original,
            "enhanced": enhanced,
            "rgb_frame": rgb_frame,

            "quality_before": quality_before,
            "quality_after": quality_after,

            "enhancement_method": method,

            "width": enhanced.shape[1],
            "height": enhanced.shape[0]
        }
