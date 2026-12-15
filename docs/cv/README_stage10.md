# SIBOOK Stage 10 — Machine Learning Classification

This is a development prototype. Camera-based cues cannot establish actual reading or comprehension. Keep the CSVs and model local; use consented data and do not treat predictions as disciplinary or attendance evidence.

## Prerequisites

Stages 1–9 are installed in the same project, including `config/stage9_rules_v3.json`. If that file is missing, recreate it from the original rules JSON with `min_pitch_deg=5.0`, `min_iris_v=0.4`. Use the same virtual environment for training and inference. Back up its dependencies before installing:

```bash
python -m pip freeze > requirements_stage9.txt
python -m pip install 'scikit-learn>=1.3,<2' 'xgboost>=2,<4' joblib
python -m pip check
python -c 'import cv2, mediapipe, torch, ultralytics, sklearn, xgboost, joblib; print("Imports OK")'
python -m unittest discover -s tests -p test_ml_classifier.py -v
```

If XGBoost import complains about libomp on macOS, install the OpenMP runtime using Homebrew (`brew install libomp`) if Homebrew is already available, or consult the official XGBoost installation instructions. Do not alter your working environment unnecessarily.

## Train and compare

```bash
python main_stage10.py --dataset data/processed/pilot_v1/frame_dataset.csv --rules config/stage9_rules_v3.json --folds 3 --output-dir outputs/stage10_pilot_v1
```

Only train rows are used. Group by recording when there is one training participant, otherwise group by participant. The program checks group disjointness and binary class presence in all folds. It first tries StratifiedGroupKFold; if needed it searches seeded whole-group assignments for a feasible balanced split using labels/group counts only. It never uses model scores to choose a split. Every held-out row gets exactly one prediction per candidate. AWAY and UNOBSERVABLE are not included in binary model fit. The Stage 9 observability and presence gates are unchanged. Rule baseline is fixed RB-V3, previously selected using this pilot, so its scores and selected-model CV scores are development comparisons rather than independent test evidence.

The model chosen by pooled three-state Macro F1 (tie: lower visible nonreading false reading rate) is refit on all eligible train frames. `--select-model logistic|svm|random_forest|xgboost` can override the automatic selection; use a new output directory. `--models logistic svm` can run a reduced set if needed. Use a different `--output-dir` for every run. Existing output directories are intentionally not overwritten. Do not assume an ML model is better than RB-V3 if the report says otherwise.

Output files: `ml_report.json`, `model_comparison.csv`, `oof_predictions.csv`, `fold_metrics.csv` (binary before gates), `activity_results.csv`, `selected_model.joblib`. The report contains fold assignments, full confusion matrices, per-state metrics, binary metrics before gates and selection details. All metrics are frame weighted except mean recording accuracy. No independent test is available in the one-participant pilot. Even recording-held-out evaluation may learn setup or activity-specific shortcuts.

## Live or MP4 inference

```bash
python main_stage10_live.py --source 0 --fps 10 --object-fps 2 --imgsz 640 --object-conf 0.25 --low-ear 0.18 --mode original --bundle outputs/stage10_pilot_v1/selected_model.joblib
python main_stage10_live.py --source data/raw/book_test.mp4 --headless --bundle outputs/stage10_pilot_v1/selected_model.joblib
```

Q exits. The score is a margin for SVM (default threshold 0), or a model probability estimate for the other models (default threshold .5). These are not calibrated reading probabilities. `--threshold` optionally changes the decision for live experiments; do not tune on test data. Quality/presence gates remain unchanged, including their limitations for occlusion and missed detection. No temporal smoothing yet. No video is automatically saved. Only load your own locally generated trusted joblib bundles (pickle can execute code). Train and infer using the same versions. Treat serialized model files as potentially sensitive too.

## Later: independent evaluation

Once the Stage 8 main dataset has participant-disjoint train, validation and test subsets, train again with `--dataset data/processed/dataset_v1/frame_dataset.csv` and a new output directory. Training uses only train rows; the group split uses participant IDs when multiple training participants exist. For a frozen bundle, evaluate on validation and then test using separate output paths, e.g.:

```bash
python main_stage10.py --dataset data/processed/dataset_v1/frame_dataset.csv --bundle outputs/stage10_main/selected_model.joblib --split test --output-dir outputs/stage10_test
```

Do not change the model or thresholds using the test results. The pilot is not a representative dataset; additional consenting participants and recordings are needed to assess generalization. Do not upload personal feature CSVs or model bundles to public repositories.
