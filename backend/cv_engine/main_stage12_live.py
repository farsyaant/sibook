import argparse
import json
from dataclasses import asdict
from src.features.session_verification import SessionTracker, SESSION_FIELDS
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
from src.features.eye_features import EyeFeatureExtractor, draw_eyes
from src.features.motion_features import MotionExtractor, FEATURES, draw_motion
from collections import Counter
from src.features.feature_fusion import feature_row
from src.features.ml_classifier import load_bundle, predict_row, validate_threshold
from src.features.temporal_analysis import TemporalAnalyzer, TemporalConfig, TEMPORAL_FIELDS, METHODS
from src.detection.object_detector import ObjectDetector, ObjectCache, object_features, draw_objects


def fmt(angles):
    if angles is None:
        return "N/A"
    return " / ".join(f"{v:+.1f}" for v in angles)


def scalar(v):
    return "N/A" if v is None else f"{v:.3f}"


def render_session_ui(video, row, decision, smooth, debug_lines=None):
    """Draw an independent dashboard; never modify the source video or predictions."""
    canvas = np.full((560, 1000, 3), (21, 24, 29), dtype=np.uint8)
    font = cv2.FONT_HERSHEY_SIMPLEX
    def text(value, x, y, size=.52, color=(224, 229, 236), weight=1, max_w=326):
        value = str(value)
        while cv2.getTextSize(value, font, size, weight)[0][0] > max_w and size > .32:
            size -= .025
        if cv2.getTextSize(value, font, size, weight)[0][0] > max_w:
            while value and cv2.getTextSize(value + '...', font, size, weight)[0][0] > max_w:
                value = value[:-1]
            value += '...'
        cv2.putText(canvas, value, (x, y), font, size, color, weight, cv2.LINE_AA)
    def fmt_time(value):
        seconds = max(0, int(float(value)))
        m, sec = divmod(seconds, 60)
        h, m = divmod(m, 60)
        return f'{h:02d}:{m:02d}:{sec:02d}' if h else f'{m:02d}:{sec:02d}'
    muted = (159, 169, 184)
    colors = {'READING': (134, 220, 130), 'UNCERTAIN': (85, 191, 248), 'ABSENT': (186, 175, 157)}
    state = smooth['temporal_state']
    color = colors.get(state, muted)
    text('SIBOOK  /  CV STAGE 12', 18, 30, .62, weight=2, max_w=590)
    text('LOCAL CAMERA PREVIEW', 18, 55, .42, muted, max_w=590)
    # Fit, do not stretch or crop, within a separate 620 x 458 preview area.
    h, w = video.shape[:2]
    scale = min(620 / w, 458 / h)
    vw, vh = max(1, round(w * scale)), max(1, round(h * scale))
    preview = cv2.resize(video, (vw, vh), interpolation=cv2.INTER_AREA if scale < 1 else cv2.INTER_LINEAR)
    vx, vy = 12 + (620-vw)//2, 68 + (458-vh)//2
    canvas[vy:vy+vh, vx:vx+vw] = preview
    cv2.rectangle(canvas, (644, 12), (987, 547), (35, 39, 47), -1)
    if debug_lines is not None:
        text('DEBUG  /  D to return', 659, 35, .52, weight=1)
        for i, line in enumerate(debug_lines):
            if i >= 27: break
            text(line, 659, 54 + i*18, .40, color if i == 1 else muted, max_w=315)
    else:
        status = row['session_status']
        text('READING SESSION', 660, 37, .53, muted)
        text(status, 660, 65, .62, weight=2)
        text(state, 660, 102, .83, color, 2)
        text('Raw: ' + smooth['raw_state'], 660, 125, .46, muted)
        text('Estimated reading time', 660, 156, .49, muted)
        text(fmt_time(row['session_reading_s']), 658, 207, 1.65, (134,220,130), 3)
        keys = ('reading','uncertain','absent','paused','gap')
        durations = {k: float(row['session_' + k + '_s']) for k in keys}
        elapsed = sum(durations.values())
        text('Elapsed: ' + fmt_time(elapsed), 660, 233, .5)
        bar_colors = [(117,190,122),(74,174,225),(158,154,145),(175,133,170),(100,108,227)]
        cv2.rectangle(canvas, (660,249), (971,260), (60,65,75), -1)
        if elapsed > 0:
            cumulative=0.
            for k,c in zip(keys,bar_colors):
                x1=660+round(312*cumulative/elapsed)
                cumulative+=durations[k]
                x2=660+round(312*cumulative/elapsed)
                if x2>x1: cv2.rectangle(canvas,(x1,249),(x2-1,260),c,-1)
        for i,(label,k) in enumerate([('Uncertain','uncertain'),('Absent','absent'),('Manual pause','paused'),('Camera gap','gap')]):
            y=285+26*i
            text(label,660,y,.47,muted,max_w=175)
            text(f'{durations[k]:.1f}s',842,y,.50,max_w=130)
        cv2.line(canvas,(660,378),(971,378),(73,78,89),1)
        text('RF: ' + scalar(decision['ml_score']) + '   EMA: ' + scalar(smooth['temporal_ema']),660,399,.47)
        text('Interval: '+row['session_interval_type'],660,424,.47)
        text(smooth['temporal_reason'],660,449,.44,muted)
        text('P  Pause / resume     Q  End',660,487,.47)
        text('D  Debug     O  Overlays',660,510,.45,muted)
        text('Prototype estimate, not proof of reading',660,532,.36,muted)
    text('P pause/resume   Q end   D debug   O overlays   L landmarks', 18, 547, .42, muted, max_w=610)
    return canvas


def main():
    parser = argparse.ArgumentParser(description="SIBOOK CV - Stage 12")
    parser.add_argument("--source", default="0")
    parser.add_argument("--fps", type=float, default=10)
    parser.add_argument("--mode", choices=["original", "clahe", "gamma", "adaptive"], default="original")
    parser.add_argument("--model", default="models/pretrained/face_landmarker.task")
    parser.add_argument("--headless", action="store_true")
    parser.add_argument("--low-ear", type=float, default=0.18)
    parser.add_argument("--object-model", default="models/pretrained/yolo11n.pt")
    parser.add_argument("--object-fps", type=float, default=2)
    parser.add_argument("--object-conf", type=float, default=.25)
    parser.add_argument("--imgsz", type=int, default=640)
    parser.add_argument("--device", default="cpu")
    parser.add_argument("--max-object-age", type=float, default=None)
    parser.add_argument("--no-lk", action="store_true")
    parser.add_argument("--motion-gap", type=float, default=.35)
    parser.add_argument("--bundle", default="outputs/stage10_pilot_v1/selected_model.joblib")
    parser.add_argument("--threshold", type=float, default=.60, help="Probability-estimate threshold")
    parser.add_argument("--method", choices=METHODS, default="hysteresis")
    parser.add_argument("--exit-threshold", type=float, default=None)
    parser.add_argument("--window-s", type=float, default=1.0)
    parser.add_argument("--vote-ratio", type=float, default=.70)
    parser.add_argument("--tau-s", type=float, default=.50)
    parser.add_argument("--warmup-s", type=float, default=.50)
    parser.add_argument("--absent-s", type=float, default=1.0)
    parser.add_argument("--max-low-s", type=float, default=.50)
    parser.add_argument("--debug-ui", action="store_true", help="Show technical dashboard initially")
    args = parser.parse_args()
    bundle = load_bundle(args.bundle)
    if bundle["name"] == "svm": parser.error("Stage 12 expects probability-estimate model, not SVM margin")
    try:
        validate_threshold(bundle["name"], args.threshold)
        tc = TemporalConfig(method=args.method, threshold=args.threshold, exit_threshold=max(0.,args.threshold-.05) if args.exit_threshold is None else args.exit_threshold, window_s=args.window_s, vote_ratio=args.vote_ratio, tau_s=args.tau_s, warmup_s=args.warmup_s, absent_s=args.absent_s, max_gap_s=args.motion_gap, max_low_s=args.max_low_s)
    except ValueError as e: parser.error(str(e))
    temporal = TemporalAnalyzer(tc)
    session = SessionTracker(tc.max_gap_s)
    end_reason = "ERROR"
    temporal_times=[]; temporal_counts=Counter(); temporal_reasons=Counter()
    raw_switches=stable_switches=0; prev_states=None; prev_time=None; observed_s=0.
    expected = bundle.get("configuration")
    actual = dict(mode=args.mode, object_target_fps=args.object_fps, object_conf=args.object_conf, object_imgsz=float(args.imgsz), lk_enabled=float(not args.no_lk), motion_max_gap_s=args.motion_gap)
    if expected is not None and expected != actual: parser.error("Extraction settings differ from training configuration")
    if args.fps != 10 or args.low_ear != .18 or args.max_object_age is not None: parser.error("Stage 12 pilot expects 10 FPS, EAR .18 and default cache age")
    print("Loaded model:", bundle["name"], "threshold:", bundle["threshold"] if args.threshold is None else args.threshold)
    state_counts = Counter()
    rule_times = []
    if not math.isfinite(args.low_ear) or args.low_ear <= 0:
        parser.error("low-ear must be positive")
    if not math.isfinite(args.fps) or args.fps <= 0:
        parser.error("FPS must be positive")
    if not math.isfinite(args.object_fps) or not 0 < args.object_fps <= args.fps:
        parser.error("object-fps must be positive and <= fps")
    if not 0 < args.object_conf <= 1 or args.imgsz <= 0:
        parser.error("Invalid object confidence or imgsz")
    max_age = 1.5 / args.object_fps if args.max_object_age is None else args.max_object_age
    if not math.isfinite(max_age) or max_age <= 0:
        parser.error("Invalid max-object-age")
    motion = MotionExtractor(max_gap=args.motion_gap, use_lk=not args.no_lk)
    motion_counts = Counter()
    motion_times = []
    object_sampler = FrameSampler(target_fps=args.object_fps)
    cache = ObjectCache(max_age)
    object_times = []
    object_statuses = Counter()
    fresh_hits = Counter()
    first_object_t = last_object_t = None
    source = int(args.source) if args.source.isdigit() else args.source
    if args.headless and isinstance(source, int):
        parser.error("Use headless mode with a video file")
    sampler = FrameSampler(target_fps=args.fps)
    preprocessor = ImagePreprocessor(target_width=640, enhancement_mode=args.mode)
    estimator = HeadPoseEstimator()
    eye_extractor = EyeFeatureExtractor(low_ear=args.low_ear)
    output = Path("outputs")
    output.mkdir(exist_ok=True)
    run_id = datetime.now().strftime("%Y%m%d_%H%M%S_%f")
    log_path = output / f"session_intervals_{args.method}_{args.mode}_{args.fps:g}fps_obj{args.object_fps:g}fps_{run_id}.csv"
    fields = ["frame_id", "timestamp", "mode", "face_detected", "pose_valid", "reason",
              "pitch", "yaw", "roll", "relative_pitch", "relative_yaw", "relative_roll",
              "calibrated", "rmse_px", "normalized_error", "pose_ms", "pipeline_ms"]
    eye_keys = ["ear_valid", "iris_valid", "ear", "iris_h", "iris_v", "width_px", "openness", "reason"]
    fields += [f"{side}_{key}" for side in ("right", "left") for key in eye_keys]
    fields += ["ear_mean", "iris_h_mean", "iris_v_mean", "both_ear_valid", "both_iris_valid", "eye_ms"]
    fields += ["object_status", "object_age_s", "object_inference_ms", "object_target_fps", "object_conf", "object_imgsz", "face_area_ratio", "brightness", "contrast", "sharpness", "dark_ratio", "bright_ratio", "quality_warning"] + list(object_features(None))
    fields += FEATURES + ["motion_ms", "lk_enabled", "motion_max_gap_s"]
    fields += ["predicted_state", "ml_reason", "ml_presence", "ml_observable", "ml_score", "ml_score_kind", "ml_threshold", "ml_ms"]
    fields += TEMPORAL_FIELDS + ["temporal_ms", "temporal_method"]
    # Retain only the minimal session audit, not face/eye feature vectors.
    audit_fields = ["frame_id", "timestamp", "raw_state", "temporal_state", "temporal_reason", "ml_reason", "ml_observable", "ml_presence"] + SESSION_FIELDS
    summary_path = output / f"session_summary_{run_id}.json"
    eye_counts = Counter()
    eye_reasons = Counter()
    eye_times = []
    camera = detector = None
    last_t = first_sample = last_sample = None
    count = faces = valid = 0
    pose_times, pipeline_times, errors = [], [], []
    calibration = []
    calibration_start = None
    calibration_status = "Not calibrated"
    window = "SIBOOK CV - Stage 12"
    show_landmarks = False
    show_overlays = True
    debug_ui = args.debug_ui
    print("SIBOOK CV - Stage 12: Temporal Analysis")
    print("P: pause/resume | Q/ESC: end | D: debug | O: overlays | L: landmarks | C/X: calibration")
    print("Preview is intentionally not mirrored.")
    try:
        object_detector = ObjectDetector(args.object_model, args.object_conf, args.imgsz, args.device)
        camera = VideoCapture(source=source)
        detector = FaceLandmarkDetector(model_path=args.model)
        if not args.headless:
            cv2.namedWindow(window, cv2.WINDOW_AUTOSIZE)
        with log_path.open("w", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=audit_fields, extrasaction="ignore")
            writer.writeheader()
            while True:
                ok, frame, meta = camera.read()
                if not ok:
                    end_reason = "CAMERA_READ_FAILED" if camera.is_webcam else "VIDEO_END_OR_READ_FAILED"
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
                    eye_start = time.perf_counter()
                    eyes = eye_extractor.extract(detection, result["enhanced"].shape)
                    eye_ms = (time.perf_counter() - eye_start) * 1000
                    eye_times.append(eye_ms)
                    for side in ("right", "left"):
                        eye_counts[f"{side}_ear"] += int(eyes[side]["ear_valid"])
                        eye_counts[f"{side}_iris"] += int(eyes[side]["iris_valid"])
                        eye_reasons[f"{side}:{eyes[side]['reason']}"] += 1
                    for key in ("both_ear_valid", "both_iris_valid"):
                        eye_counts[key] += int(eyes[key])
                    object_ms = None
                    if object_sampler.should_process(t):
                        object_start = time.perf_counter()
                        # YOLO receives BGR, without enhancement, independently of MediaPipe.
                        boxes = object_detector.detect(result["original"])
                        object_ms = (time.perf_counter() - object_start) * 1000
                        object_times.append(object_ms)
                        cache.update(t, boxes)
                        if first_object_t is None:
                            first_object_t = t
                        last_object_t = t
                        for label in ("person", "book", "phone", "laptop"):
                            fresh_hits[label] += int(any(b["label"] == label for b in boxes))
                    obj_status, obj_age, boxes = cache.get(t)
                    object_statuses[obj_status] += 1
                    obj_features = object_features(boxes)
                    motion_start = time.perf_counter()
                    motion_features, arrows = motion.extract(result["original"], detection, pose, eyes, t)
                    motion_ms = (time.perf_counter() - motion_start) * 1000
                    motion_times.append(motion_ms)
                    motion_counts["status:" + motion_features["motion_status"]] += 1
                    motion_counts["lk:" + motion_features["lk_status"]] += 1
                    for key in ("landmark_motion_valid", "pose_motion_valid", "right_ear_delta_s", "left_ear_delta_s", "right_iris_h_delta_s", "left_iris_h_delta_s"):
                        motion_counts[key] += int(bool(motion_features[key]) if key.endswith("valid") else motion_features[key] is not None)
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
                    for side in ("right", "left"):
                        for key in eye_keys:
                            value = eyes[side][key]
                            row[f"{side}_{key}"] = int(value) if isinstance(value, bool) else value
                    for key in ("ear_mean", "iris_h_mean", "iris_v_mean", "both_ear_valid", "both_iris_valid"):
                        value = eyes[key]
                        row[key] = int(value) if isinstance(value, bool) else value
                    row["eye_ms"] = round(eye_ms, 3)
                    row.update(obj_features)
                    row.update({"object_status": obj_status, "object_age_s": obj_age,
                                "object_inference_ms": object_ms, "object_target_fps": args.object_fps,
                                "object_conf": args.object_conf, "object_imgsz": args.imgsz,
                                "face_area_ratio": detection["face_area_ratio"]})
                    quality = result["quality_before"]
                    row.update({key: quality[key] for key in ("brightness", "contrast", "sharpness", "dark_ratio", "bright_ratio", "quality_warning")})
                    row.update(motion_features)
                    row.update(motion_ms=round(motion_ms,3), lk_enabled=int(not args.no_lk), motion_max_gap_s=args.motion_gap)
                    rule_start = time.perf_counter()
                    decision = predict_row(feature_row(row), bundle, args.threshold)
                    rule_ms = (time.perf_counter()-rule_start)*1000
                    row.update(decision, ml_ms=round(rule_ms,3))
                    row['pipeline_ms'] = round(pipeline_ms + rule_ms,3)
                    pipeline_times[-1] += rule_ms
                    rule_times.append(rule_ms)
                    state_counts[decision['predicted_state']] += 1
                    ts = time.perf_counter()
                    smooth = temporal.update(t, decision)
                    temporal_ms = (time.perf_counter()-ts)*1000
                    temporal_times.append(temporal_ms)
                    row.update(smooth, temporal_ms=round(temporal_ms,3), temporal_method=args.method)
                    row['pipeline_ms'] = round(pipeline_ms + rule_ms + temporal_ms,3)
                    pipeline_times[-1] += temporal_ms
                    temporal_counts[smooth['temporal_state']] += 1
                    temporal_reasons[smooth['temporal_reason']] += 1
                    current_states=(smooth['raw_state'],smooth['temporal_state'])
                    if prev_time is not None and 0<t-prev_time<=tc.max_gap_s+1e-9:
                        observed_s+=t-prev_time
                        raw_switches+=int(current_states[0]!=prev_states[0]); stable_switches+=int(current_states[1]!=prev_states[1])
                    prev_time=t; prev_states=current_states
                    row.update(session.update(t, row))
                    writer.writerow(row)
                    if not args.headless:
                        display = result["enhanced"].copy()
                        if show_overlays:
                            display = draw_detection(display, detection, show_landmarks, show_landmarks)
                            display = draw_pose(display, pose)
                            display = draw_eyes(display, eyes)
                            display = draw_objects(display, boxes, obj_status)
                            display = draw_motion(display, arrows)
                        error_text = ("N/A" if pose["rmse_px"] is None else
                                      f"{pose['rmse_px']:.2f}px | Norm: {pose['normalized_error']:.3f}")
                        lines = ["SIBOOK CV - Stage 12",
                                 f"State: {smooth['temporal_state']} | Raw: {smooth['raw_state']}",
                                 f"Score: {scalar(decision['ml_score'])} | EMA: {scalar(smooth['temporal_ema'])}",
                                 f"Temporal: {smooth['temporal_reason']}",
                                 f"Session: {row['session_status']} | {row['session_interval_type']}",
                                 f"Estimated reading: {row['session_reading_s']:.1f}s",
                                 f"Uncertain: {row['session_uncertain_s']:.1f}s | Absent: {row['session_absent_s']:.1f}s",
                                 f"Paused: {row['session_paused_s']:.1f}s | Gap: {row['session_gap_s']:.1f}s",
                                 f"Reason: {decision['ml_reason']}",
                                 f"Pose: {pose['reason']} | Face: {int(detection['face_detected'])}",
                                 "Raw P/Y/R: " + fmt(raw), "Relative P/Y/R: " + fmt(relative),
                                 f"Reprojection: {error_text}",
                                 f"Pose: {pose_ms:.2f}ms | Pipeline: {pipeline_ms:.2f}ms",
                                 f"{calibration_status} | Time: {t:.1f}s",
                                 "EAR R/L: " + scalar(eyes["right"]["ear"]) + " / " + scalar(eyes["left"]["ear"]),
                                 "Iris H R/L: " + scalar(eyes["right"]["iris_h"]) + " / " + scalar(eyes["left"]["iris_h"]),
                                 "Iris V R/L: " + scalar(eyes["right"]["iris_v"]) + " / " + scalar(eyes["left"]["iris_v"]),
                                 f"Eye R/L: {eyes['right']['reason']} / {eyes['left']['reason']}",
                                 f"Eye latency: {eye_ms:.2f} ms",
                                 f"Objects: {obj_status} | Age: {scalar(obj_age)} s",
                                 "Counts P/B/HP/L: " + " / ".join(str(obj_features[f"{k}_count"]) for k in ("person", "book", "phone", "laptop")),
                                 "YOLO ms: " + scalar(object_ms),
                                 f"Motion: {motion_features['motion_status']} | {motion_ms:.2f}ms",
                                 "Landmark speed: " + scalar(motion_features["landmark_speed_norm_s"]),
                                 "Rotation deg/s: " + scalar(motion_features["rotation_speed_deg_s"]),
                                 f"LK: {motion_features['lk_status']} | N: {motion_features['lk_valid_count']}",
                                 "LK px/s: " + scalar(motion_features["lk_speed_px_s"])]
                        display = render_session_ui(display, row, decision, smooth, lines if debug_ui else None)
                        cv2.imshow(window, display)
                if not args.headless:
                    key = cv2.waitKey(1) & 0xFF
                    if key in (ord("q"), 27):
                        end_reason = "USER_STOP"
                        break
                    if key == ord("p"):
                        session.set_paused(not session.paused)
                        temporal.reset()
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
                    elif key == ord("d"):
                        debug_ui = not debug_ui
                    elif key == ord("o"):
                        show_overlays = not show_overlays
                    elif key == ord("l"):
                        show_landmarks = not show_landmarks
    except KeyboardInterrupt:
        end_reason = "INTERRUPTED"
    finally:
        # Finish at the last sampled timestamp; never extrapolate unseen time.
        summary = session.finish(end_reason)
        summary.update(temporal_config=asdict(tc), model=bundle["name"], source_kind="webcam" if isinstance(source,int) else "video", run_id=run_id)
        summary_path.write_text(json.dumps(summary, indent=2, allow_nan=False)+"\n")
        print("\nSESSION SUMMARY (provisional estimate)")
        print(json.dumps(summary, indent=2, allow_nan=False))
        print("Session summary saved to:", summary_path)
        if camera is not None:
            camera.release()
        if detector is not None:
            detector.close()
        if not args.headless:
            cv2.destroyAllWindows()
        print("\nML LIVE SUMMARY")
        print(f"Processed frames: {count}\nFaces detected: {faces}\nValid poses: {valid}")
        if count:
            print(f"Face detection rate: {faces/count:.2%}")
            print(f"Pose coverage (all samples): {valid/count:.2%}")
            print(f"Average pose latency: {np.mean(pose_times):.2f} ms")
            print(f"Average pipeline latency: {np.mean(pipeline_times):.2f} ms")
            print(f"P95 pipeline latency: {np.percentile(pipeline_times, 95):.2f} ms")
        if count:
            for key in ("right_ear", "left_ear", "right_iris", "left_iris", "both_ear_valid", "both_iris_valid"):
                print(f"{key} coverage: {eye_counts[key]/count:.2%} ({eye_counts[key]}/{count})")
            print(f"Average eye feature latency: {np.mean(eye_times):.2f} ms")
            print("Eye status counts:", dict(eye_reasons))
        if faces:
            print(f"Valid pose rate (detected faces): {valid/faces:.2%}")
        if errors:
            print(f"Average accepted reprojection RMSE: {np.mean(errors):.2f} px")
        if count > 1 and last_sample > first_sample:
            print(f"Effective sampling FPS: {(count-1)/(last_sample-first_sample):.2f}")
        print(f"YOLO inference calls: {len(object_times)}")
        print("Object cache status counts:", dict(object_statuses))
        if object_times:
            print(f"Mean YOLO latency: {np.mean(object_times):.2f} ms")
            print(f"P95 YOLO latency: {np.percentile(object_times,95):.2f} ms")
            for label in ("person", "book", "phone", "laptop"):
                print(f"{label} detection rate (fresh only): {fresh_hits[label]/len(object_times):.2%} ({fresh_hits[label]}/{len(object_times)})")
        if len(object_times)>1 and last_object_t>first_object_t:
            print(f"Effective object sampling FPS: {(len(object_times)-1)/(last_object_t-first_object_t):.2f}")
        if count:
            print(f"Average motion latency: {np.mean(motion_times):.2f} ms")
            print(f"P95 motion latency: {np.percentile(motion_times,95):.2f} ms")
            for key in ("landmark_motion_valid", "pose_motion_valid", "right_ear_delta_s", "left_ear_delta_s", "right_iris_h_delta_s", "left_iris_h_delta_s", "lk:OK"):
                print(f"{key} coverage: {motion_counts[key]/count:.2%} ({motion_counts[key]}/{count})")
            print("Motion status counts:", dict(motion_counts))
        print("TEMPORAL LIVE SUMMARY (provisional predictions)")
        print("Temporal config:",tc)
        print("Raw state counts:",dict(state_counts))
        print("Temporal state counts:",dict(temporal_counts))
        print("Temporal reason counts:",dict(temporal_reasons))
        print("Raw switches:",raw_switches,"Temporal switches:",stable_switches,"Contiguous seconds:",round(observed_s,3))
        if temporal_times: print(f"Mean temporal latency: {np.mean(temporal_times):.3f} ms")
        if rule_times: print(f"Mean ML + gate + fusion latency: {np.mean(rule_times):.3f} ms")
        print(f"Log saved to: {log_path}")


if __name__ == "__main__":
    main()
