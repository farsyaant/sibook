import argparse
import csv
import math
import time
from datetime import datetime
from pathlib import Path

import cv2
import numpy as np

from src.acquisition.video_capture import VideoCapture
from src.preprocessing.frame_sampler import FrameSampler
from src.preprocessing.preprocessor import ImagePreprocessor
from src.detection.face_landmarker import FaceLandmarkDetector
from src.detection.visualization import draw_detection
from src.features.head_pose import HeadPoseEstimator, draw_pose


def fmt(angles):
    if angles is None:
        return "N/A"
    return " / ".join(f"{v:+.1f}" for v in angles)


def main():
    parser = argparse.ArgumentParser(description="SIBOOK CV - Stage 4")
    parser.add_argument("--source", default="0")
    parser.add_argument("--fps", type=float, default=10)
    parser.add_argument("--mode", choices=["original", "clahe", "gamma", "adaptive"], default="original")
    parser.add_argument("--model", default="models/pretrained/face_landmarker.task")
    parser.add_argument("--headless", action="store_true")
    args = parser.parse_args()
    if not math.isfinite(args.fps) or args.fps <= 0:
        parser.error("FPS must be positive")
    source = int(args.source) if args.source.isdigit() else args.source
    if args.headless and isinstance(source, int):
        parser.error("Use headless mode with a video file")
    sampler = FrameSampler(target_fps=args.fps)
    preprocessor = ImagePreprocessor(target_width=640, enhancement_mode=args.mode)
    estimator = HeadPoseEstimator()
    output = Path("outputs")
    output.mkdir(exist_ok=True)
    run_id = datetime.now().strftime("%Y%m%d_%H%M%S_%f")
    log_path = output / f"head_pose_{args.mode}_{args.fps:g}fps_{run_id}.csv"
    fields = ["frame_id", "timestamp", "mode", "face_detected", "pose_valid", "reason",
              "pitch", "yaw", "roll", "relative_pitch", "relative_yaw", "relative_roll",
              "calibrated", "rmse_px", "normalized_error", "pose_ms", "pipeline_ms"]
    camera = detector = None
    last_t = first_sample = last_sample = None
    count = faces = valid = 0
    pose_times, pipeline_times, errors = [], [], []
    calibration = []
    calibration_start = None
    calibration_status = "Not calibrated"
    window = "SIBOOK CV - Stage 4"
    show_landmarks = False
    print("SIBOOK CV - Stage 4: Head Pose Estimation")
    print("C: calibrate neutral | X: reset | L: toggle landmarks | Q/ESC: exit")
    print("Preview is intentionally not mirrored.")
    try:
        camera = VideoCapture(source=source)
        detector = FaceLandmarkDetector(model_path=args.model)
        if not args.headless:
            cv2.namedWindow(window, cv2.WINDOW_AUTOSIZE)
        with log_path.open("w", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=fields)
            writer.writeheader()
            while True:
                ok, frame, meta = camera.read()
                if not ok:
                    break
                t = meta["timestamp"]
                if not camera.is_webcam and (not math.isfinite(t) or t < 0 or
                                             (last_t is not None and t <= last_t)):
                    fps = camera.source_fps
                    if not math.isfinite(fps) or fps <= 0:
                        raise RuntimeError("Invalid video timestamp and FPS")
                    t = 0.0 if last_t is None else last_t + 1.0 / fps
                last_t = t
                if sampler.should_process(t):
                    start = time.perf_counter()
                    result = preprocessor.process(frame)
                    detection = detector.detect(result["rgb_frame"], t)
                    pose_start = time.perf_counter()
                    pose = estimator.estimate(detection, result["enhanced"].shape)
                    pose_ms = (time.perf_counter() - pose_start) * 1000
                    pipeline_ms = (time.perf_counter() - start) * 1000
                    pose_times.append(pose_ms)
                    pipeline_times.append(pipeline_ms)
                    count += 1
                    faces += int(detection["face_detected"])
                    valid += int(pose["valid"])
                    if pose["valid"]:
                        errors.append(pose["rmse_px"])
                    if first_sample is None:
                        first_sample = t
                    last_sample = t
                    # Calibration uses future valid frames, never silently assumes a neutral pose.
                    if calibration_start is not None:
                        if t - calibration_start > 6:
                            calibration_start = None
                            calibration = []
                            calibration_status = "Calibration failed; press C"
                        elif pose["valid"]:
                            calibration.append(pose["rotation"])
                            calibration_status = f"Hold neutral: {len(calibration)}/15"
                            if len(calibration) >= 15:
                                estimator.calibrate(calibration)
                                calibration_start = None
                                calibration = []
                                calibration_status = "Calibrated"
                                # Recompute current relative angles using the new reference.
                                from src.features.head_pose import rotation_to_angles
                                pose["relative_angles"] = rotation_to_angles(
                                    pose["rotation"] @ estimator.neutral_rotation.T)
                    raw = pose["raw_angles"] if pose["valid"] else None
                    relative = pose["relative_angles"] if pose["valid"] else None
                    row = {"frame_id": meta["frame_id"], "timestamp": round(t, 4),
                           "mode": args.mode, "face_detected": int(detection["face_detected"]),
                           "pose_valid": int(pose["valid"]), "reason": pose["reason"],
                           "calibrated": int(estimator.neutral_rotation is not None),
                           "rmse_px": pose["rmse_px"], "normalized_error": pose["normalized_error"],
                           "pose_ms": round(pose_ms, 3), "pipeline_ms": round(pipeline_ms, 3)}
                    for keys, values in [(["pitch", "yaw", "roll"], raw),
                                         (["relative_pitch", "relative_yaw", "relative_roll"], relative)]:
                        row.update(dict(zip(keys, values if values is not None else [None] * 3)))
                    writer.writerow(row)
                    if not args.headless:
                        display = draw_detection(result["enhanced"], detection,
                                                 show_landmarks, show_landmarks)
                        display = draw_pose(display, pose)
                        display = cv2.copyMakeBorder(display, 166, 0, 0, 0, cv2.BORDER_CONSTANT,
                                                     value=(25, 25, 25))
                        error_text = ("N/A" if pose["rmse_px"] is None else
                                      f"{pose['rmse_px']:.2f}px | Norm: {pose['normalized_error']:.3f}")
                        lines = ["SIBOOK CV - Stage 4",
                                 f"Pose: {pose['reason']} | Face: {int(detection['face_detected'])}",
                                 "Raw P/Y/R: " + fmt(raw), "Relative P/Y/R: " + fmt(relative),
                                 f"Reprojection: {error_text}",
                                 f"Pose: {pose_ms:.2f}ms | Pipeline: {pipeline_ms:.2f}ms",
                                 f"{calibration_status} | Time: {t:.1f}s"]
                        for i, line in enumerate(lines):
                            color = (0, 230, 0) if i == 1 and pose["valid"] else (230, 230, 230)
                            cv2.putText(display, line, (10, 20 + i * 22), cv2.FONT_HERSHEY_SIMPLEX,
                                        0.5, color, 1, cv2.LINE_AA)
                        cv2.imshow(window, display)
                if not args.headless:
                    key = cv2.waitKey(1) & 0xFF
                    if key in (ord("q"), 27):
                        break
                    if key == ord("c"):
                        estimator.reset()
                        calibration = []
                        calibration_start = t
                        calibration_status = "Hold neutral: 0/15"
                    elif key == ord("x"):
                        estimator.reset()
                        calibration = []
                        calibration_start = None
                        calibration_status = "Not calibrated"
                    elif key == ord("l"):
                        show_landmarks = not show_landmarks
    finally:
        if camera is not None:
            camera.release()
        if detector is not None:
            detector.close()
        if not args.headless:
            cv2.destroyAllWindows()
        print("\nHEAD POSE SUMMARY")
        print(f"Processed frames: {count}\nFaces detected: {faces}\nValid poses: {valid}")
        if count:
            print(f"Face detection rate: {faces/count:.2%}")
            print(f"Pose coverage (all samples): {valid/count:.2%}")
            print(f"Average pose latency: {np.mean(pose_times):.2f} ms")
            print(f"Average pipeline latency: {np.mean(pipeline_times):.2f} ms")
            print(f"P95 pipeline latency: {np.percentile(pipeline_times, 95):.2f} ms")
        if faces:
            print(f"Valid pose rate (detected faces): {valid/faces:.2%}")
        if errors:
            print(f"Average accepted reprojection RMSE: {np.mean(errors):.2f} px")
        if count > 1 and last_sample > first_sample:
            print(f"Effective sampling FPS: {(count-1)/(last_sample-first_sample):.2f}")
        print(f"Log saved to: {log_path}")


if __name__ == "__main__":
    main()
