"""Stage 10: binary reading estimation with existing Stage 9 safety/quality gates.
No identity recognition; model outputs are estimates, not proof of reading.
"""
from dataclasses import asdict
import math
import platform
import numpy as np
import sklearn
import joblib
from sklearn.impute import SimpleImputer
from sklearn.preprocessing import StandardScaler
from sklearn.pipeline import Pipeline
from sklearn.linear_model import LogisticRegression
from sklearn.svm import SVC
from sklearn.ensemble import RandomForestClassifier
from src.features.feature_fusion import FEATURES, number
from src.features.rule_classifier import RuleConfig, classify

NAMES = ('logistic', 'svm', 'random_forest', 'xgboost')
ELIGIBLE = {'READING_CUES', 'READING_EVIDENCE_INSUFFICIENT'}
V3 = RuleConfig(min_pitch_deg=5.0, min_iris_v=.4)


def matrix(rows):
    return np.array([[np.nan if (v := number(r[k])) is None else v for k in FEATURES] for r in rows], dtype=np.float64)


def make_model(name, y, seed=42, jobs=2):
    if set(np.unique(y)) != {0, 1}:
        raise ValueError('Both binary classes required in training')
    imp = SimpleImputer(strategy='median', add_indicator=True, keep_empty_features=True)
    if name == 'logistic':
        return Pipeline([('impute', imp), ('scale', StandardScaler()), ('model', LogisticRegression(C=1, max_iter=2000, class_weight='balanced', random_state=seed))])
    if name == 'svm':
        return Pipeline([('impute', imp), ('scale', StandardScaler()), ('model', SVC(C=1, kernel='rbf', gamma='scale', class_weight='balanced', probability=False, random_state=seed))])
    if name == 'random_forest':
        return Pipeline([('impute', imp), ('model', RandomForestClassifier(n_estimators=200, max_depth=8, min_samples_leaf=5, class_weight='balanced', random_state=seed, n_jobs=jobs))])
    if name == 'xgboost':
        from xgboost import XGBClassifier
        return XGBClassifier(n_estimators=200, max_depth=3, learning_rate=.05, subsample=.8, colsample_bytree=.8, scale_pos_weight=float(np.sum(y==0)/np.sum(y==1)), objective='binary:logistic', eval_metric='logloss', tree_method='hist', random_state=seed, n_jobs=jobs, missing=np.nan)
    raise ValueError(f'Unknown model {name}')


def score_kind(name):
    return 'margin' if name == 'svm' else 'probability_estimate'


def default_threshold(name):
    return 0.0 if name == 'svm' else .5


def scores(model, name, X):
    return np.asarray(model.decision_function(X) if name=='svm' else model.predict_proba(X)[:, list(model.classes_).index(1)], dtype=float)


def gate(row, rules=V3):
    return classify(row, rules)


def combine(g, score, name, threshold):
    eligible = g['rule_reason'] in ELIGIBLE
    if eligible:
        valid = score is not None and math.isfinite(score)
        state = 'READING' if valid and score >= threshold else 'UNCERTAIN'
        reason = ('ML_READING' if state == 'READING' else 'ML_NONREADING_OR_LOW_SCORE') if valid else 'ML_SCORE_UNAVAILABLE'
    else:
        state, reason = g['predicted_state'], g['rule_reason']
    return dict(predicted_state=state, ml_reason=reason, ml_presence=g['rule_presence'], ml_observable=g['rule_observable'], ml_score=float(score) if eligible and score is not None and math.isfinite(score) else None, ml_score_kind=score_kind(name), ml_threshold=threshold)


def predict_row(row, bundle, threshold=None):
    name=bundle['name']; rules=RuleConfig(**bundle['rules']); g=gate(row, rules)
    threshold=bundle['threshold'] if threshold is None else threshold
    validate_threshold(name, threshold)
    score=float(scores(bundle['model'],name,matrix([row]))[0]) if g['rule_reason'] in ELIGIBLE else None
    return combine(g,score,name,threshold)


def validate_threshold(name, threshold):
    if not math.isfinite(threshold) or (name!='svm' and not 0<=threshold<=1):
        raise ValueError('Threshold must be finite; probability estimate requires 0..1')


def versions(name):
    v={'python':platform.python_version(), 'numpy':np.__version__, 'sklearn':sklearn.__version__, 'joblib':joblib.__version__}
    if name=='xgboost':
        import xgboost
        v['xgboost']=xgboost.__version__
    return v


def make_bundle(name,model,rules,participants,config=None):
    return dict(format_version=1,name=name,model=model,features=list(FEATURES),threshold=default_threshold(name),rules=asdict(rules),versions=versions(name),training_participants=sorted(participants),configuration=config)


def load_bundle(path):
    # joblib uses pickle; never load a file from an untrusted source.
    b=joblib.load(path)
    if b.get('format_version')!=1 or b.get('features')!=list(FEATURES) or b.get('name') not in NAMES:
        raise ValueError('Model bundle incompatible with Stage 10 schema')
    current=versions(b['name'])
    for k in current:
        if k!='python' and current[k]!=b['versions'].get(k):
            raise ValueError(f'Model dependency mismatch: {k}; retrain in current environment')
    validate_threshold(b['name'], b['threshold']); RuleConfig(**b['rules'])
    return b
