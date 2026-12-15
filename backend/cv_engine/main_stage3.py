
import cv2
import time
import csv
import math
import argparse
import numpy as np

from pathlib import Path
from datetime import datetime

from src.acquisition.video_capture import VideoCapture

from src.preprocessing.frame_sampler import FrameSampler
from src.preprocessing.preprocessor import ImagePreprocessor

from src.detection.face_landmarker import FaceLandmarkDetector

from src.detection.visualization import (
    draw_detection,
    extract_face_roi
)


def main():
    parser = argparse.ArgumentParser(
        description="SIBOOK CV - Stage 3"
    )

    parser.add_argument("--source", default="0")

    parser.add_argument(
        "--fps",
        type=float,
        default=10
    )

    parser.add_argument(
        "--mode",
        choices=[
            "original",
            "clahe",
            "gamma",
            "adaptive"
        ],
        default="original"
    )

    parser.add_argument(
        "--model",
        default="models/pretrained/face_landmarker.task"
    )

    parser.add_argument(
        "--confidence",
        type=float,
        default=0.5
    )

    parser.add_argument(
        "--headless",
        action="store_true"
    )

    args = parser.parse_args()

    if not 0 <= args.confidence <= 1:
        parser.error("Confidence must be between 0 and 1")

    if not math.isfinite(args.fps) or args.fps <= 0:
        parser.error("FPS must be positive")

    if args.headless and args.source.isdigit():
        parser.error(
            "Use headless mode with recorded video"
        )

    source = (
        int(args.source)
        if args.source.isdigit()
        else args.source
    )

    sampler = FrameSampler(
        target_fps=args.fps
    )

    preprocessor = ImagePreprocessor(
        target_width=640,
        enhancement_mode=args.mode
    )

    # Initialize counters
    processed_count = 0
    detected_count = 0

    preprocessing_times = []
    inference_times = []
    pipeline_times = []

    first_sample_timestamp = None
    last_sample_timestamp = None
    last_timestamp = None

    show_all_landmarks = True
    show_key_landmarks = True
    show_roi = False

    window_name = "SIBOOK CV - Stage 3"
    roi_window_name = "SIBOOK - Face ROI"

    window_initialized = False
    roi_visible = False

    # Unique CSV file for each experiment
    Path("outputs").mkdir(exist_ok=True)

    run_id = datetime.now().strftime(
        "%Y%m%d_%H%M%S_%f"
    )

    log_path = Path(
        f"outputs/face_detection_"
        f"{args.mode}_{args.fps:g}fps_{run_id}.csv"
    )

    fields = [
        "frame_id",
        "timestamp",
        "mode",
        "enhancement_method",
        "face_detected",
        "num_landmarks",
        "face_area_ratio",
        "brightness",
        "contrast",
        "sharpness",
        "quality_warning",
        "preprocessing_ms",
        "inference_ms",
        "pipeline_ms"
    ]

    camera = None
    detector = None

    print("=" * 50)
    print("SIBOOK COMPUTER VISION PROTOTYPE")
    print("Stage 3: Face Landmark Detection")
    print("=" * 50)
    print(f"Source: {source}")
    print(f"Sampling FPS: {args.fps}")
    print(f"Enhancement: {args.mode}")
    print(f"Confidence threshold: {args.confidence}")
    print("L: Toggle all landmarks")
    print("K: Toggle key landmarks")
    print("R: Toggle face ROI")
    print("Q / ESC: Exit")
    print("=" * 50)

    try:
        camera = VideoCapture(source=source)

        detector = FaceLandmarkDetector(
            model_path=args.model,
            min_detection_confidence=args.confidence,
            min_presence_confidence=args.confidence,
            min_tracking_confidence=args.confidence
        )

        if not args.headless:
            cv2.namedWindow(
                window_name,
                cv2.WINDOW_NORMAL
            )

        with open(
            log_path,
            "w",
            newline=""
        ) as log_file:

            writer = csv.DictWriter(
                log_file,
                fieldnames=fields
            )

            writer.writeheader()

            while True:
                ret, frame, metadata = camera.read()

                if not ret:
                    print("Video ended or frame unavailable.")
                    break

                timestamp = metadata["timestamp"]

                # Repair invalid timestamps for recorded video
                if not camera.is_webcam:

                    invalid_timestamp = (
                        not math.isfinite(timestamp)
                        or timestamp < 0
                        or (
                            last_timestamp is not None
                            and timestamp <= last_timestamp
                        )
                    )

                    if invalid_timestamp:
                        fps = camera.source_fps

                        if not math.isfinite(fps) or fps <= 0:
                            raise RuntimeError(
                                "Invalid video timestamp and FPS"
                            )

                        timestamp = (
                            last_timestamp + 1.0 / fps
                            if last_timestamp is not None
                            else 0.0
                        )

                last_timestamp = timestamp

                if sampler.should_process(timestamp):

                    pipeline_start = time.perf_counter()

                    # ========================
                    # STAGE 2: PREPROCESSING
                    # ========================

                    start = time.perf_counter()

                    result = preprocessor.process(frame)

                    preprocessing_ms = (
                        time.perf_counter() - start
                    ) * 1000

                    # ========================
                    # STAGE 3: FACE LANDMARKER
                    # ========================

                    start = time.perf_counter()

                    detection = detector.detect(
                        result["rgb_frame"],
                        timestamp
                    )

                    inference_ms = (
                        time.perf_counter() - start
                    ) * 1000

                    pipeline_ms = (
                        time.perf_counter() - pipeline_start
                    ) * 1000

                    # ========================
                    # METRICS
                    # ========================

                    processed_count += 1

                    if detection["face_detected"]:
                        detected_count += 1

                    preprocessing_times.append(
                        preprocessing_ms
                    )

                    inference_times.append(
                        inference_ms
                    )

                    pipeline_times.append(
                        pipeline_ms
                    )

                    detection_rate = (
                        detected_count / processed_count
                    ) * 100

                    if first_sample_timestamp is None:
                        first_sample_timestamp = timestamp

                    last_sample_timestamp = timestamp

                    quality = result["quality_after"]

                    # ========================
                    # CSV LOGGING
                    # ========================

                    writer.writerow({
                        "frame_id": metadata["frame_id"],
                        "timestamp": round(timestamp, 4),

                        "mode": args.mode,

                        "enhancement_method": (
                            result["enhancement_method"]
                        ),

                        "face_detected": int(
                            detection["face_detected"]
                        ),

                        "num_landmarks": (
                            detection["num_landmarks"]
                        ),

                        "face_area_ratio": (
                            detection["face_area_ratio"]
                        ),

                        "brightness": quality["brightness"],
                        "contrast": quality["contrast"],
                        "sharpness": quality["sharpness"],

                        "quality_warning": int(
                            quality["quality_warning"]
                        ),

                        "preprocessing_ms": round(
                            preprocessing_ms, 3
                        ),

                        "inference_ms": round(
                            inference_ms, 3
                        ),

                        "pipeline_ms": round(
                            pipeline_ms, 3
                        )
                    })

                    # ========================
                    # VISUALIZATION
                    # ========================

                    if not args.headless:

                        display = draw_detection(
                            result["enhanced"],
                            detection,
                            show_all_landmarks,
                            show_key_landmarks
                        )

                        if camera.is_webcam:
                            display = cv2.flip(
                                display, 1
                            )

                        # Separate metrics from image
                        display = cv2.copyMakeBorder(
                            display,
                            190, 0, 0, 0,
                            cv2.BORDER_CONSTANT,
                            value=(25, 25, 25)
                        )

                        face_status = (
                            "FACE DETECTED"
                            if detection["face_detected"]
                            else "FACE NOT DETECTED"
                        )

                        lines = [
                            "SIBOOK CV - Stage 3",
                            f"Status: {face_status}",

                            (
                                "Landmarks: "
                                f"{detection['num_landmarks']}"
                            ),

                            (
                                "Face area: "
                                f"{detection['face_area_ratio']:.1%}"
                            ),

                            (
                                "Detection rate: "
                                f"{detection_rate:.1f}%"
                            ),

                            (
                                "Preprocessing: "
                                f"{preprocessing_ms:.2f} ms"
                            ),

                            (
                                "Inference: "
                                f"{inference_ms:.2f} ms"
                                f" | Total: {pipeline_ms:.2f} ms"
                            ),

                            (
                                f"Frame: {metadata['frame_id']}"
                                f" | Time: {timestamp:.2f}s"
                            )
                        ]

                        for i, line in enumerate(lines):

                            color = (230, 230, 230)

                            if i == 1:
                                color = (
                                    (0, 255, 0)
                                    if detection["face_detected"]
                                    else (0, 180, 255)
                                )

                            cv2.putText(
                                display,
                                line,
                                (10, 22 + i * 23),
                                cv2.FONT_HERSHEY_SIMPLEX,
                                0.55,
                                color,
                                1,
                                cv2.LINE_AA
                            )

                        cv2.imshow(
                            window_name,
                            display
                        )

                        if not window_initialized:
                            cv2.resizeWindow(
                                window_name,
                                display.shape[1],
                                display.shape[0]
                            )

                            window_initialized = True

                        # Optional face ROI window
                        if show_roi:

                            roi = extract_face_roi(
                                result["enhanced"],
                                detection
                            )

                            if roi is not None:
                                cv2.imshow(
                                    roi_window_name,
                                    roi
                                )

                                roi_visible = True

                            elif roi_visible:
                                cv2.destroyWindow(
                                    roi_window_name
                                )

                                roi_visible = False

                if not args.headless:

                    key = cv2.waitKey(1) & 0xFF

                    if key == ord("q") or key == 27:
                        break

                    elif key == ord("l"):
                        show_all_landmarks = (
                            not show_all_landmarks
                        )

                    elif key == ord("k"):
                        show_key_landmarks = (
                            not show_key_landmarks
                        )

                    elif key == ord("r"):
                        show_roi = not show_roi

                        if not show_roi and roi_visible:
                            cv2.destroyWindow(
                                roi_window_name
                            )

                            roi_visible = False

    finally:
        if camera is not None:
            camera.release()

        if detector is not None:
            detector.close()

        if not args.headless:
            cv2.destroyAllWindows()

        print("\n" + "=" * 50)
        print("FACE DETECTION SUMMARY")
        print("=" * 50)

        print(f"Processed frames: {processed_count}")
        print(f"Faces detected: {detected_count}")

        print(
            "Faces not detected:",
            processed_count - detected_count
        )

        if processed_count > 0:

            print(
                "Face detection rate:",
                f"{detected_count / processed_count:.2%}"
            )

            print(
                "Average preprocessing latency:",
                f"{np.mean(preprocessing_times):.2f} ms"
            )

            print(
                "Average inference latency:",
                f"{np.mean(inference_times):.2f} ms"
            )

            print(
                "Average pipeline latency:",
                f"{np.mean(pipeline_times):.2f} ms"
            )

            print(
                "P95 pipeline latency:",
                f"{np.percentile(pipeline_times, 95):.2f} ms"
            )

        if (
            processed_count > 1
            and first_sample_timestamp is not None
            and last_sample_timestamp > first_sample_timestamp
        ):
            effective_fps = (
                (processed_count - 1)
                / (
                    last_sample_timestamp
                    - first_sample_timestamp
                )
            )

            print(
                "Effective sampling FPS:",
                f"{effective_fps:.2f}"
            )

        print(f"Log saved to: {log_path}")
        print("Face detection stopped.")


if __name__ == "__main__":
    main()
