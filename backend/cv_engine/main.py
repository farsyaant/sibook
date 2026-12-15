
from datetime import datetime

import cv2
import time
import math
import argparse
import csv

from pathlib import Path

from src.acquisition.video_capture import VideoCapture

from src.preprocessing.frame_sampler import FrameSampler
from src.preprocessing.preprocessor import ImagePreprocessor


MODES = [
    "original",
    "clahe",
    "gamma",
    "adaptive"
]


def create_panel(frame, title, quality, mirror=False):
    display = frame.copy()

    if mirror:
        display = cv2.flip(display, 1)

    # Place metrics above image, not over the face
    panel = cv2.copyMakeBorder(
        display,
        155, 0, 0, 0,
        cv2.BORDER_CONSTANT,
        value=(25, 25, 25)
    )

    lines = [
        title.upper(),
        f"Brightness: {quality['brightness']:.2f}",
        f"Contrast: {quality['contrast']:.2f}",
        f"Sharpness: {quality['sharpness']:.2f}",
        (
            f"Dark: {quality['dark_ratio']:.1%}"
            f" | Bright: {quality['bright_ratio']:.1%}"
        ),
        (
            f"{quality['brightness_status']}"
            f" | {quality['blur_status']}"
        )
    ]

    for i, text in enumerate(lines):
        color = (
            (0, 230, 255)
            if i == 0
            else (230, 230, 230)
        )

        cv2.putText(
            panel,
            text,
            (10, 22 + i * 24),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.55,
            color,
            1,
            cv2.LINE_AA
        )

    return panel


def main():
    parser = argparse.ArgumentParser(
        description="SIBOOK CV - Stage 2"
    )

    parser.add_argument(
        "--source",
        default="0"
    )

    parser.add_argument(
        "--fps",
        type=float,
        default=10
    )

    parser.add_argument(
        "--mode",
        choices=MODES,
        default="original"
    )

    args = parser.parse_args()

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

    camera = VideoCapture(source=source)

    window_name = "SIBOOK CV - Stage 2"

    Path("outputs").mkdir(
        parents=True,
        exist_ok=True
    )

    from datetime import datetime

    run_id = datetime.now().strftime("%Y%m%d_%H%M%S")

    log_path = Path(
        f"outputs/preprocessing_{args.mode}_{args.fps:g}fps_{run_id}.csv"
    )

    fields = [
        "frame_id",
        "timestamp",
        "mode",
        "method",
        "brightness_before",
        "brightness_after",
        "contrast_before",
        "contrast_after",
        "sharpness_before",
        "sharpness_after",
        "dark_ratio_before",
        "dark_ratio_after",
        "bright_ratio_before",
        "bright_ratio_after",
        "quality_warning_before",
        "quality_warning_after",
        "latency_ms"
    ]

    processed_count = 0
    total_latency = 0.0
    last_timestamp = None
    first_timestamp = None
    window_initialized = False

    print("=" * 45)
    print("SIBOOK COMPUTER VISION PROTOTYPE")
    print("Stage 2: Image Preprocessing")
    print("=" * 45)
    print(f"Source: {source}")
    print(f"Target sampling FPS: {args.fps}")
    print(f"Enhancement mode: {args.mode}")
    print("1: Original")
    print("2: CLAHE")
    print("3: Gamma correction")
    print("4: Adaptive")
    print("Q / ESC: Exit")
    print("=" * 45)

    try:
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
                    break

                timestamp = metadata["timestamp"]

                # Fallback for missing / non-increasing
                # timestamps in recorded videos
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

                if first_timestamp is None:
                    first_timestamp = timestamp

                if sampler.should_process(timestamp):

                    # Measure preprocessing latency
                    start = time.perf_counter()

                    result = preprocessor.process(frame)

                    latency = (
                        time.perf_counter() - start
                    ) * 1000

                    total_latency += latency
                    processed_count += 1

                    before = result["quality_before"]
                    after = result["quality_after"]

                    # Save numerical metrics only
                    writer.writerow({
                        "frame_id": metadata["frame_id"],
                        "timestamp": round(timestamp, 4),

                        "mode": preprocessor.enhancement_mode,
                        "method": result["enhancement_method"],

                        "brightness_before": before["brightness"],
                        "brightness_after": after["brightness"],

                        "contrast_before": before["contrast"],
                        "contrast_after": after["contrast"],

                        "sharpness_before": before["sharpness"],
                        "sharpness_after": after["sharpness"],

                        "dark_ratio_before": before["dark_ratio"],
                        "dark_ratio_after": after["dark_ratio"],

                        "bright_ratio_before": before["bright_ratio"],
                        "bright_ratio_after": after["bright_ratio"],

                        "quality_warning_before": before["quality_warning"],
                        "quality_warning_after": after["quality_warning"],

                        "latency_ms": round(latency, 3)
                    })

                    # Create comparison panels
                    left = create_panel(
                        result["original"],
                        "Original",
                        before,
                        mirror=camera.is_webcam
                    )

                    right = create_panel(
                        result["enhanced"],
                        (
                            "Processed: "
                            + result["enhancement_method"]
                        ),
                        after,
                        mirror=camera.is_webcam
                    )

                    comparison = cv2.hconcat([
                        left,
                        right
                    ])

                    display = cv2.copyMakeBorder(
                        comparison,
                        0, 40, 0, 0,
                        cv2.BORDER_CONSTANT,
                        value=(25, 25, 25)
                    )

                    footer = (
                        f"Frame: {metadata['frame_id']} | "
                        f"Time: {timestamp:.2f}s | "
                        f"Samples: {processed_count} | "
                        f"Latency: {latency:.2f}ms"
                    )

                    cv2.putText(
                        display,
                        footer,
                        (10, display.shape[0] - 13),
                        cv2.FONT_HERSHEY_SIMPLEX,
                        0.55,
                        (0, 255, 0),
                        1,
                        cv2.LINE_AA
                    )

                    # Limit visualization width
                    scale = min(
                        1.0,
                        1100 / display.shape[1]
                    )

                    if scale < 1.0:
                        display = cv2.resize(
                            display,
                            None,
                            fx=scale,
                            fy=scale,
                            interpolation=cv2.INTER_AREA
                        )

                    cv2.imshow(window_name, display)

                    if not window_initialized:
                        cv2.resizeWindow(
                            window_name,
                            display.shape[1],
                            display.shape[0]
                        )
                        window_initialized = True

                # Handle keyboard even on skipped frames
                key = cv2.waitKey(1) & 0xFF

                if key == ord("q") or key == 27:
                    break

                if key in [
                    ord("1"),
                    ord("2"),
                    ord("3"),
                    ord("4")
                ]:
                    mode_index = key - ord("1")

                    preprocessor.enhancement_mode = (
                        MODES[mode_index]
                    )

                    print(
                        "Enhancement mode:",
                        MODES[mode_index]
                    )

    finally:
        camera.release()
        cv2.destroyAllWindows()

        print("\n" + "=" * 45)
        print("PREPROCESSING SUMMARY")
        print("=" * 45)
        print(f"Processed frames: {processed_count}")

        if processed_count > 0:
            print(
                "Average preprocessing latency:",
                f"{total_latency / processed_count:.2f} ms"
            )

        if (
            processed_count > 1
            and first_timestamp is not None
            and last_timestamp > first_timestamp
        ):
            effective_fps = (
                processed_count - 1
            ) / (
                last_timestamp - first_timestamp
            )

            print(
                "Effective sampling FPS:",
                f"{effective_fps:.2f}"
            )

        print(f"Log saved to: {log_path}")
        print("Preprocessing stopped.")


if __name__ == "__main__":
    main()
