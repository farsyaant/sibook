"""Causal, timestamp-aware stabilization of Stage 10 scores. No identity or reading proof."""
from collections import deque
from dataclasses import dataclass, asdict
import math

METHODS = ('raw','vote','ema','hysteresis')
ELIGIBLE = {'ML_READING','ML_NONREADING_OR_LOW_SCORE'}
STATES = ('READING','ABSENT','UNCERTAIN')

@dataclass(frozen=True)
class TemporalConfig:
    method: str = 'hysteresis'
    threshold: float = .60
    exit_threshold: float = .55
    window_s: float = 1.0
    vote_ratio: float = .70
    tau_s: float = .50
    warmup_s: float = .50
    absent_s: float = 1.0
    max_gap_s: float = .35
    max_low_s: float = .50
    min_samples: int = 3

    def __post_init__(self):
        if self.method not in METHODS: raise ValueError('Unknown temporal method')
        vals = asdict(self); vals.pop('method')
        if not all(isinstance(v,(int,float)) and not isinstance(v,bool) and math.isfinite(v) for v in vals.values()): raise ValueError('Invalid temporal parameters')
        if not (0<=self.exit_threshold<=self.threshold<=1 and 0<self.vote_ratio<=1 and self.window_s>0 and self.tau_s>0 and 0<=self.warmup_s<self.window_s and self.absent_s>=0 and self.max_gap_s>0 and self.max_low_s>=0 and isinstance(self.min_samples,int) and self.min_samples>=1): raise ValueError('Temporal parameters out of range')

class TemporalAnalyzer:
    def __init__(self, config=None):
        self.config = config or TemporalConfig()
        self.reset()

    def reset(self):
        self.last_t = None
        self._clear()

    def _clear(self):
        self.history = deque(); self.ema = None; self.first_eligible = None
        self.last_eligible = None; self.low_since = None; self.absent_since = None
        self.state = 'UNCERTAIN'; self.n_eligible = 0

    def update(self, timestamp, decision):
        c=self.config; t=float(timestamp)
        if not math.isfinite(t): raise ValueError('Nonfinite timestamp')
        gap=self.last_t is not None and (t<=self.last_t or t-self.last_t>c.max_gap_s+1e-9)
        if gap: self._clear()
        self.last_t=t
        reason=decision.get('ml_reason'); score=decision.get('ml_score')
        valid = reason in ELIGIBLE and decision.get('ml_observable') == 1 and decision.get('ml_presence') == 1
        try: score=float(score)
        except (TypeError,ValueError): score=None
        valid=valid and score is not None and math.isfinite(score) and 0<=score<=1
        absent=(reason=='BOTH_NEGATIVE_PROVISIONAL' and decision.get('ml_observable')==1 and decision.get('ml_presence')==0)
        raw='READING' if valid and score>=c.threshold else 'ABSENT' if absent else 'UNCERTAIN'
        def result(state, why, ema=None, vote=None, n=0, duration=0.):
            self.state=state
            return dict(raw_state=raw, temporal_state=state, temporal_reason=why, temporal_ema=ema, temporal_vote_ratio=vote, temporal_samples=n, temporal_support_s=duration, temporal_gap_reset=int(gap))
        if c.method=='raw':
            return result(raw,'RAW_THRESHOLD' if valid else reason or 'GATE_UNKNOWN')
        if absent:
            start=self.absent_since
            self._clear(); self.absent_since=t if start is None else start
            elapsed=t-self.absent_since
            return result('ABSENT' if elapsed+1e-9>=c.absent_s else 'UNCERTAIN','ABSENT_CONFIRMED' if elapsed+1e-9>=c.absent_s else 'ABSENT_PENDING',duration=elapsed)
        if not valid:
            self._clear()
            return result('UNCERTAIN',reason if reason not in ELIGIBLE and reason else 'ML_SCORE_UNAVAILABLE')
        self.absent_since=None
        if self.first_eligible is None: self.first_eligible=t
        self.n_eligible+=1
        dt=0 if self.last_eligible is None else t-self.last_eligible
        self.ema=score if self.ema is None else (-math.expm1(-dt/c.tau_s))*score+math.exp(-dt/c.tau_s)*self.ema
        self.last_eligible=t
        self.history.append((t,score>=c.threshold))
        while self.history and t-self.history[0][0]>c.window_s+1e-9: self.history.popleft()
        ratio=sum(v for _,v in self.history)/len(self.history)
        duration=t-self.first_eligible
        if score<c.threshold:
            if self.low_since is None: self.low_since=t
        else: self.low_since=None
        low_too_long=self.low_since is not None and t-self.low_since+1e-9>=c.max_low_s
        if duration+1e-9<c.warmup_s or len(self.history)<c.min_samples:
            state,why='UNCERTAIN','WARMUP'
        elif low_too_long:
            state,why='UNCERTAIN','SUSTAINED_LOW_SCORE'
        else:
            cutoff=c.exit_threshold if c.method=='hysteresis' and self.state=='READING' else c.threshold
            passed=ratio>=c.vote_ratio if c.method=='vote' else self.ema>=cutoff
            state,why=('READING','TEMPORAL_READING') if passed else ('UNCERTAIN','TEMPORAL_LOW_SCORE')
        return result(state,why,self.ema,ratio,len(self.history),duration)

TEMPORAL_FIELDS=['raw_state','temporal_state','temporal_reason','temporal_ema','temporal_vote_ratio','temporal_samples','temporal_support_s','temporal_gap_reset']
