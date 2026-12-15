"""Conservative timestamp accounting for provisional reading estimates."""
from collections import Counter
import math

BUCKETS = ('reading','uncertain','absent','paused','gap')
STATES = {'READING','UNCERTAIN','ABSENT'}
ELIGIBLE = {'ML_READING','ML_NONREADING_OR_LOW_SCORE'}
SESSION_FIELDS = ['session_status','session_interval_type','session_interval_s'] + [f'session_{x}_s' for x in BUCKETS]

class SessionTracker:
    def __init__(self, max_gap_s=.35, require_raw=True):
        self.max_gap_s=float(max_gap_s)
        if not math.isfinite(self.max_gap_s) or self.max_gap_s<=0: raise ValueError('Invalid max gap')
        self.require_raw=bool(require_raw)
        self.totals=Counter({k:0. for k in BUCKETS})
        self.intervals=Counter(); self.events=[]; self.first_t=None; self.last_t=None
        self.prev=None; self.paused=False; self.pause_touched=False; self.ended=False; self.frames=0
        self.end_reason=None

    def set_paused(self, paused):
        if self.ended: raise RuntimeError('Session ended')
        paused=bool(paused)
        if self.paused!=paused:
            self.paused=paused; self.pause_touched=True
            self.events.append({'event':'PAUSE' if paused else 'RESUME','after_sample_s':self.last_t})

    def _classify(self, row):
        state=row.get('temporal_state'); raw=row.get('raw_state'); reason=row.get('ml_reason')
        if state not in STATES or raw not in STATES: return 'uncertain'
        def flag(key, value):
            try: return float(row.get(key))==value
            except (ValueError,TypeError): return False
        if not flag('ml_observable',1): return 'uncertain'
        if state=='READING' and reason in ELIGIBLE and flag('ml_presence',1) and (not self.require_raw or raw=='READING'):
            return 'reading'
        if state=='ABSENT' and raw=='ABSENT' and reason=='BOTH_NEGATIVE_PROVISIONAL' and flag('ml_presence',0): return 'absent'
        return 'uncertain'

    def update(self, timestamp, row):
        if self.ended: raise RuntimeError('Session ended')
        t=float(timestamp)
        if not math.isfinite(t) or t<0: raise ValueError('Invalid timestamp')
        if self.last_t is not None and t<=self.last_t: raise ValueError('Timestamp must increase strictly')
        current='paused' if self.paused else self._classify(row)
        dt=0.; bucket='start'
        if self.last_t is None:
            self.first_t=t; self.events.append({'event':'START','sample_s':t})
        else:
            dt=t-self.last_t
            if dt>self.max_gap_s+1e-9: bucket='gap'
            elif self.pause_touched or current=='paused' or self.prev=='paused': bucket='paused'
            elif current==self.prev and current in ('reading','absent'): bucket=current
            else: bucket='uncertain'
            self.totals[bucket]+=dt; self.intervals[bucket]+=1
        self.last_t=t; self.prev=current; self.pause_touched=False; self.frames+=1
        return {'session_status':'PAUSED' if self.paused else 'ACTIVE','session_interval_type':bucket,'session_interval_s':dt,**{f'session_{k}_s':self.totals[k] for k in BUCKETS}}

    def finish(self, reason='STOPPED'):
        if not self.ended:
            self.ended=True; self.end_reason=reason; self.events.append({'event':'END','sample_s':self.last_t,'reason':reason})
        return self.summary()

    def summary(self):
        elapsed=0. if self.first_t is None else self.last_t-self.first_t
        active=elapsed-self.totals['paused']
        observed=self.totals['reading']+self.totals['uncertain']+self.totals['absent']
        return dict(status='ENDED' if self.ended else 'PAUSED' if self.paused else 'ACTIVE', end_reason=self.end_reason, frames=self.frames, first_sample_s=self.first_t,last_sample_s=self.last_t,elapsed_s=elapsed, active_s=active, observed_active_s=observed, durations_s=dict(self.totals), reading_fraction_active=self.totals['reading']/active if active>0 else None, observed_fraction_active=observed/active if active>0 else None, intervals=dict(self.intervals),events=list(self.events),max_gap_s=self.max_gap_s,require_raw_reading=self.require_raw, accounting_error_s=elapsed-sum(self.totals.values()), disclaimer='Provisional visual estimate; not proof of reading or comprehension. First-to-last sample only; no extrapolation.')
