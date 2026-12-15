# SIBOOK Stage 11 — Temporal Analysis

Install stages 1–10 first. Extract the ZIP into the project; no new dependencies or training are required. Keep the same virtual environment as Stage 10. Only load trusted locally produced Joblib bundles. All scores are estimates of visual activity, not proof of reading or comprehension.

## Tests

```bash
python -m unittest discover -s tests -p test_temporal_analysis.py -v
```

## Offline development replay

```bash
python main_stage11.py --oof outputs/stage10_pilot_v1/oof_predictions.csv --output-dir outputs/stage11_pilot_v1
```

Replays only Random Forest out-of-fold rows by default, ordered by participant, recording and timestamp. No model fit or future frame is used. The six variants are raw thresholds .50, .60, .70, trailing 1-second voting at .60, time-aware EMA at .60, and EMA with hysteresis (.60 enter/.55 exit). All three smoothed methods require 0.5 s elapsed and at least 3 samples, clear history on invalid gates, and stop READING if raw score has remained below .60 for .5 s. ABSENT is provisional until 1 s of contiguous double-negative evidence; the raw methods retain Stage 10 immediate ABSENT. All smoothed variants reset across recording boundaries, non-increasing time and gaps >.35 s. The offline replay does not reset on ground-truth activity changes; missing annotated frames can create gaps, however. No evidence is carried across recordings. Vote uses sample proportion, not duration-weighted votes. EMA uses alpha=1-exp(-dt/tau), with tau=.5 s. These values are experimental. Temporal methods do not correct a persistent false reading prediction or reliably detect all covered cameras. They may reduce recall by delaying entry or clearing history.

Outputs: `temporal_comparison.csv`, `temporal_report.json`, `activity_results.csv`, `temporal_predictions.csv`. `raw_0.50` should match the Stage 10 pooled RF metrics. State switches are counted only between contiguous frames in the same recording, with observed elapsed time as denominator for switches/minute. Fewer switches alone are not evidence of accuracy. OOF replay uses one participant and previously tuned development data; it is not independent testing. Existing output directories are not overwritten. No transition ground truth is available to measure true transition delays reliably. The comparison of raw vs smoothed includes absence debounce as well as score smoothing.

## Live and recorded video

```bash
python main_stage11_live.py --source 0 --bundle outputs/stage10_pilot_v1/selected_model.joblib --method hysteresis --threshold .60
python main_stage11_live.py --source data/raw/book_test.mp4 --headless --method hysteresis --threshold .60
```

Same extraction settings as Stage 10: 10 FPS, YOLO 2 FPS, imgsz 640, confidence .25, original, EAR .18, LK enabled. `--method raw|vote|ema|hysteresis` changes the temporal method. Default hysteresis exit = threshold minus .05 (bounded at zero), override `--exit-threshold .55`. Other options: `--window-s`, `--vote-ratio`, `--tau-s`, `--warmup-s`, `--absent-s`, `--max-low-s`. Probability-estimate models only (not SVM). Q exits. The log keeps Stage 10 `predicted_state` (raw), and adds `raw_state`, `temporal_state` (final temporal prediction), `temporal_reason`, `temporal_ema`, `temporal_vote_ratio`, `temporal_samples`, `temporal_support_s`, `temporal_gap_reset`, `temporal_ms`, and `temporal_method`. The live summary shows raw vs temporal switches and counts. On camera read failure the inherited loop exits; no reading time should be credited after the final timestamp. Stage 12 must handle this explicitly. No video is saved automatically. Protect personal feature logs. Do not use predictions as disciplinary or attendance evidence.

No session duration verification or window-level feature retraining is included in this increment. The actual Mac webcam and pilot OOF file are not available in the build environment; the unit tests use synthetic inputs.
