
import cv2
import time


class VideoCapture:
    def __init__(
        self,
        source=0,
        width=640,
        height=480,
        fps=30
    ):
        self.source = source
        self.is_webcam = isinstance(source, int)
        self.cap = cv2.VideoCapture(source)

        if not self.cap.isOpened():
            self.cap.release()
            raise RuntimeError(
                f"Cannot open video source: {source}"
            )

        # Request webcam configuration
        if self.is_webcam:
            self.cap.set(cv2.CAP_PROP_FRAME_WIDTH, width)
            self.cap.set(cv2.CAP_PROP_FRAME_HEIGHT, height)
            self.cap.set(cv2.CAP_PROP_FPS, fps)

        # Read actual video properties
        self.width = int(
            self.cap.get(cv2.CAP_PROP_FRAME_WIDTH)
        )
        self.height = int(
            self.cap.get(cv2.CAP_PROP_FRAME_HEIGHT)
        )
        self.source_fps = self.cap.get(
            cv2.CAP_PROP_FPS
        )

        self.frame_id = 0
        self.start_time = None

    def read(self):
        ret, frame = self.cap.read()

        if not ret:
            return False, None, None

        current_time = time.perf_counter()

        if self.start_time is None:
            self.start_time = current_time

        self.frame_id += 1

        # Generate timestamp
        if self.is_webcam:
            timestamp = current_time - self.start_time
        else:
            timestamp = self.cap.get(
                cv2.CAP_PROP_POS_MSEC
            ) / 1000.0

        metadata = {
            "frame_id": self.frame_id,
            "timestamp": timestamp,
            "width": frame.shape[1],
            "height": frame.shape[0],
            "source_fps": self.source_fps,
        }

        return True, frame, metadata

    def release(self):
        self.cap.release()
