# Stage 9 — Rule-based Classification

Extract the archive into the existing SIBOOK project. No new dependencies; Stage 1–8 remain unchanged.

```bash
python -m unittest discover -s tests -p test_rule_classifier.py -v
python main_stage9.py --dataset data/processed/pilot_v1/frame_dataset.csv --split train --output-dir outputs/stage9_pilot_v1
python main_stage9_live.py --source 0 --fps 10 --object-fps 2 --imgsz 640 --object-conf 0.25 --low-ear 0.18 --mode original
python main_stage9_live.py --source data/raw/book_test.mp4 --headless
```

Offline output directories must be new (choose another name for repeated runs). `activity_feature_stats.csv` gives training-only p10/median/p90, means and coverage. Thresholds in `config/stage9_rules.json` are heuristic starting values, not thresholds fitted on actual pilot features. Use EDA to decide revisions on train only. Do not tune on validation/test and then claim independent evaluation.

Policy: reject insufficient global image quality; infer presence using face and recent object result. Both negative under adequate global quality gives provisional ABSENT; stale/unknown or person without face gives UNCERTAIN. Multiple detected people also give UNCERTAIN. Score: book 2, down pose 1, relative vertical iris ratio 1, low landmark velocity 1. Require score >= 3 plus book with a directional cue OR both directional cues and low motion. Phone/laptop alone contribute no points. Missing cues contribute no evidence. Score is not probability. Iris is not actual gaze; no inference of comprehension or identity. Pose/iris/motion and object detection may be wrong; absence is not confirmed by one frame. Temporal persistence/hysteresis and session verification are deferred to Stage 11–12. Never use this prototype for punitive or high-stakes decisions. Data remain local; do not upload camera recordings or participant-level features publicly.

Offline report includes fixed 3-class macro F1, per-state precision/recall/F1, confusion matrix, reading recall, visible non-reading false-reading rate, and breakdown by activity. Pilot train results are development diagnostics only. Webcam preview and CSV contain provisional per-frame states; no ground truth metrics for live input.
