# SIBOOK Stage 8 — Feature fusion and dataset construction

Run from the existing `sibook-cv` project root. Python standard library only; Stage 7 dependencies are needed only to extract features from new recordings. No new model. Existing files are not replaced.

```bash
mkdir -p data/features data/processed
python -m unittest discover -s tests -p test_feature_fusion.py -v
cp data/annotations/manifest_template.csv data/annotations/manifest.csv
```

Collect only with explicit consent, locally; use pseudonymous participant IDs. Do not upload raw recordings or feature logs to public repositories. Add `data/features/`, `data/annotations/manifest.csv`, and `data/processed/` to `.gitignore` (keep the empty template and example). Prefer volunteered self-recordings, and follow applicable institutional/guardian consent requirements. Avoid filming other people. Raw videos are optional for collection: Stage 7 webcam output stores numerical logs; record deliberate single-activity clips and note their intervals. If an activity is ambiguous, label it as such rather than guessing. Keep source videos private and delete according to your agreed retention plan.

Run Stage 7 with fixed settings (`--fps 10 --object-fps 2 --imgsz 640 --object-conf .25 --low-ear .18 --mode original --motion-gap .35`, with LK enabled) for every recording. Copy the unique CSV from `outputs/` into `data/features/`, and reference its project-relative path in the manifest. For separate clips use unique recording IDs; multiple segments in the same recording must use the same CSV, participant and split. Do not reuse one video as multiple independent recordings, even if you re-extract it. `start_s` inclusive, `end_s` exclusive, both in the source log timebase. `manifest_example.csv` is illustrative, not collected data. The actual annotations must be manually established from the known activity or reviewed recording, never the model output. Check last timestamp via `tail -n 1 data/features/P001_R001.csv | cut -d, -f2` and set end accordingly (e.g. last timestamp + 0.05 s for a complete 10 FPS clip).

Activities: READ_PHYSICAL, READ_DIGITAL, READ_PAGE_TURN, READ_PAUSE, PHONE_OTHER, TALKING, IDLE, OTHER_VISIBLE, AWAY, UNOBSERVABLE, AMBIGUOUS. Reading pauses must actually be part of a reading task; ambiguous intervals should be marked AMBIGUOUS. AWAY only when actual absence is established and camera observation adequate. UNOBSERVABLE is a known visual limitation, not proof of absence. Visible non-reading maps to UNCERTAIN in the three-state user-facing policy, but is kept as negative class for training the reading model. Expected state is a policy target, not a prediction.

```bash
python main_stage8.py --manifest data/annotations/manifest.csv --pilot --output-dir data/processed/pilot_v1
# When multiple independent participants and all splits are available:
python main_stage8.py --manifest data/annotations/manifest.csv --output-dir data/processed/dataset_v1
```

Pilot mode accepts train-only data; never report independent test accuracy from it. Normal mode requires all three splits, no participant overlap, and both reading/non-reading examples in each. For a meaningful evaluation, use several distinct participants per split if possible, and fix splits before tuning. The program detects identical CSV bytes but cannot recognize re-extracted copies of the same video, or incorrectly assigned participant IDs; maintain your recording inventory. Stage 7 logs do not record every extraction parameter (e.g. low EAR and target frame FPS), so freeze configuration externally as well.

By default discard the first .75 seconds and last .25 seconds of each annotation segment and any rows whose cached/previous observations cross the start. These are exploratory guards, not scientifically validated thresholds. Ensure segments are long enough and verify timestamps. All unannotated rows are dropped. Missing numeric values stay blank; no global imputation/scaling, balancing or feature selection is fitted here. Use `feature_schema.json` as the explicit allow-list of 69 candidate numeric inputs, not all CSV columns. Fit transforms on train only later. Relative angles are excluded from this baseline because neutral calibration is optional; raw angles are estimates. Training missingness is reported; split counts are for dataset auditing, not tuning on test. Frame counts are not independent samples; subsequent windowing must stay within recording and annotation segment. 

Outputs: frame_dataset.csv, train/validation/test.csv, reading_train/validation/test.csv (visible reading vs visible non-reading only), feature_schema.json, train_missingness.csv, dataset_report.json. Output directory must be new to prevent accidental overwrite. No camera access or model training happens in Stage 8.
