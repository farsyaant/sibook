# SIBOOK — Stage 12: provisional session estimation

Requires working Stages 1–11 and the locally trained Stage 10 bundle. No new dependencies.

```sh
python -m unittest discover -s tests -p test_session_verification.py -v
python main_stage12.py --predictions outputs/stage11_pilot_v1/temporal_predictions.csv --output-dir outputs/stage12_pilot_v1
python main_stage12_live.py --source 0 --bundle outputs/stage10_pilot_v1/selected_model.joblib --method hysteresis --threshold 0.60
python main_stage12_live.py --source data/raw/book_test.mp4 --headless
```

P toggles manual pause/resume; Q/Escape stops. Smoothing history resets on both pause and resume. Classification continues locally while paused (P does not turn off the camera); Q ends capture. Camera read failure ends the session without credit for the period after the last sample. Video time is media time, not processing time. The timer starts at the first processed sample and ends at the last; no time is extrapolated before or after these samples.

Accounting: each interval goes into exactly one of reading, uncertain, absent, paused or gap. A gap >0.35 s takes precedence even during pause; pause or a pause/resume event excludes the whole adjacent interval conservatively. Reading requires both endpoint samples to pass the observability and presence gates, and both raw and temporal state to be READING. Absent requires both endpoints to pass the absent gate and have confirmed ABSENT. All other contiguous active intervals are uncertain. No identity recognition. Session outputs are estimates, not proof of reading or comprehension. Active time is elapsed minus paused (includes gaps). Observed active time excludes gaps. Camera failure or errors do not add any extrapolated time. The classifier still has large false-positive rates; no automatic rewards or punitive actions should depend on these estimates.

Live outputs: `outputs/session_summary_<run_id>.json` and `outputs/session_intervals_*.csv`. Audit contains timestamps, state/gate reasons, and interval accounting, not raw frames or face/eye feature vectors. Keep even these logs private. Recording replay generates `session_results.csv`, `session_intervals.csv`, `session_report.json` in a new output folder. It selects the existing Stage 11 `hysteresis`, threshold 0.60 predictions and resets at each participant/recording boundary. Expected-state labels are used only for evaluation. Reference duration is approximated from adjacent matching labels within allowed gaps, not continuous ground truth. Intervals spanning label transitions do not contribute to the reference; error therefore remains approximate. Choose another output directory for repeated runs (existing directory is rejected).

Tests: 12 synthetic unit tests, including offline replay. Python syntax checked. Actual Stage 11 prediction CSV, model bundle, camera, and Stage 1–3 runtime are not available in the build environment; full integration on the user's device remains untested.
