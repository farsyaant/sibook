"""Stage 9: conservative, explainable frame-level policy, not a gaze detector."""
from dataclasses import dataclass, asdict
import json
import math
from pathlib import Path
from src.features.feature_fusion import number

STATES = ('READING','ABSENT','UNCERTAIN')

@dataclass(frozen=True)
class RuleConfig:
    min_brightness: float = 30.0
    max_brightness: float = 225.0
    min_contrast: float = 8.0
    max_dark_ratio: float = .95
    max_bright_ratio: float = .95
    max_object_age_s: float = .75
    min_pitch_deg: float = 15.0
    max_pitch_deg: float = 65.0
    max_abs_yaw_deg: float = 35.0
    max_abs_roll_deg: float = 35.0
    min_iris_v: float = .60
    max_iris_v: float = 1.2
    max_landmark_speed: float = .45
    min_reading_score: float = 3.0

    def __post_init__(self):
        if any(isinstance(v,bool) or not isinstance(v,(int,float)) or not math.isfinite(v) for v in asdict(self).values()):
            raise ValueError('All thresholds must be finite numbers')
        if not (0 <= self.min_brightness < self.max_brightness <= 255 and 0 <= self.min_contrast <= 128 and 0 <= self.max_dark_ratio <= 1 and 0 <= self.max_bright_ratio <= 1 and self.max_object_age_s > 0 and 0 <= self.min_pitch_deg < self.max_pitch_deg <= 180 and 0 < self.max_abs_yaw_deg <= 180 and 0 < self.max_abs_roll_deg <= 180 and -.2 <= self.min_iris_v <= self.max_iris_v <= 1.2 and self.max_landmark_speed >= 0 and 0 < self.min_reading_score <= 5):
            raise ValueError('Threshold out of range')

    @classmethod
    def load(cls, path=None):
        if path is None: return cls()
        return cls(**json.loads(Path(path).read_text()))


def classify(row, config=None):
    c = config or RuleConfig()
    def n(k): return number(row.get(k))
    def yes(k): return n(k) == 1
    def result(state, reason, presence=None, observable=None, score=None, cues=()):
        return dict(predicted_state=state, rule_reason=reason, rule_presence=presence,
                    rule_observable=observable, reading_score=score, rule_cues='|'.join(cues))
    # Only severe global quality failures gate decisions. These are heuristics,
    # not an occlusion detector; a plausible-looking covered camera can pass.
    vals = [n(k) for k in ('brightness','contrast','dark_ratio','bright_ratio')]
    if any(v is None for v in vals):
        return result('UNCERTAIN','QUALITY_UNKNOWN',observable=None)
    b,ct,dark,bright = vals
    if not (c.min_brightness <= b <= c.max_brightness and ct >= c.min_contrast and 0 <= dark <= c.max_dark_ratio and 0 <= bright <= c.max_bright_ratio):
        return result('UNCERTAIN','QUALITY_INSUFFICIENT',observable=0)
    age=n('object_age_s')
    obj=yes('object_available') and age is not None and 0 <= age <= c.max_object_age_s
    person=n('person_detected') if obj else None
    face=n('face_detected')
    if obj and n('person_count') is not None and n('person_count')>1:
        return result('UNCERTAIN','MULTIPLE_PERSONS',1,1)
    if face==0 and person==0:
        return result('ABSENT','BOTH_NEGATIVE_PROVISIONAL',0,1)
    if face!=1 and person!=1:
        return result('UNCERTAIN','PRESENCE_UNKNOWN',observable=1)
    if face!=1:
        return result('UNCERTAIN','PERSON_WITHOUT_FACE',1,1)
    # Context plus geometry: no device cue alone counts as reading evidence.
    cues=[]; score=0.0
    book=obj and yes('book_detected')
    p,y,r=(n(k) for k in ('pitch','yaw','roll'))
    down=(yes('pose_valid') and all(v is not None for v in (p,y,r)) and c.min_pitch_deg<=p<=c.max_pitch_deg and abs(y)<=c.max_abs_yaw_deg and abs(r)<=c.max_abs_roll_deg)
    iv=n('iris_v_mean')
    iris=yes('both_iris_valid') and iv is not None and c.min_iris_v<=iv<=c.max_iris_v
    m=n('landmark_speed_norm_s')
    stable=yes('landmark_motion_valid') and m is not None and 0<=m<=c.max_landmark_speed
    for label, active, weight in [('BOOK',book,2),('DOWN_POSE',down,1),('DOWN_IRIS',iris,1),('LOW_MOTION',stable,1)]:
        if active: cues.append(label); score+=weight
    # Guard: with no book, require both directional cues. A book alone,
    # low motion alone, or a phone/laptop alone cannot cause READING.
    sufficient=(book and (down or iris)) or (down and iris and stable)
    if sufficient and score>=c.min_reading_score:
        return result('READING','READING_CUES',1,1,score,cues)
    return result('UNCERTAIN','READING_EVIDENCE_INSUFFICIENT',1,1,score,cues)
