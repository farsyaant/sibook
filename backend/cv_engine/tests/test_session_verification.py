import csv, tempfile, unittest
from pathlib import Path
from src.features.session_verification import SessionTracker
from main_stage12 import run

def row(state='READING',raw=None,reason=None,observable=1,presence=None):
    raw=raw or state
    return dict(temporal_state=state,raw_state=raw,ml_reason=reason or ('BOTH_NEGATIVE_PROVISIONAL' if state=='ABSENT' else 'ML_READING' if raw=='READING' else 'ML_NONREADING_OR_LOW_SCORE'),ml_observable=observable,ml_presence=int(state!='ABSENT') if presence is None else presence)

class TestSession(unittest.TestCase):
    def test_first_sample_no_credit(self):
        s=SessionTracker(); s.update(3,row()); self.assertEqual(s.finish()['elapsed_s'],0)
    def test_irregular_timestamps(self):
        s=SessionTracker()
        for t in [0,.07,.19,.34]: s.update(t,row())
        self.assertAlmostEqual(s.summary()['durations_s']['reading'],.34)
    def test_transition_conservative(self):
        s=SessionTracker(); s.update(0,row()); s.update(.1,row('UNCERTAIN')); s.update(.2,row()); s.update(.3,row())
        self.assertAlmostEqual(s.totals['uncertain'],.2); self.assertAlmostEqual(s.totals['reading'],.1)
    def test_smoothing_not_credit(self):
        s=SessionTracker(); s.update(0,row()); s.update(.1,row(raw='UNCERTAIN')); self.assertAlmostEqual(s.totals['uncertain'],.1)
    def test_gate(self):
        for bad in [row(observable=0),row(reason='MULTIPLE_PERSONS'),row(presence=0),row(reason='PERSON_WITHOUT_FACE')]:
            s=SessionTracker(); s.update(0,row()); s.update(.1,bad); self.assertEqual(s.totals['reading'],0)
    def test_absent(self):
        s=SessionTracker(); s.update(0,row('ABSENT')); s.update(.1,row('ABSENT')); self.assertAlmostEqual(s.totals['absent'],.1)
    def test_gap(self):
        s=SessionTracker(); s.update(0,row()); s.update(1,row()); s.update(1.1,row()); self.assertEqual(s.totals['gap'],1); self.assertAlmostEqual(s.totals['reading'],.1)
    def test_pause_resume(self):
        s=SessionTracker(); s.update(0,row()); s.set_paused(True); s.update(.1,row()); s.set_paused(False); s.update(.2,row()); s.update(.3,row()); self.assertAlmostEqual(s.totals['paused'],.2); self.assertAlmostEqual(s.totals['reading'],.1)
    def test_pause_toggle_between_samples(self):
        s=SessionTracker(); s.update(0,row()); s.set_paused(True); s.set_paused(False); s.update(.1,row()); self.assertAlmostEqual(s.totals['paused'],.1)
    def test_invalid_time(self):
        s=SessionTracker(); s.update(0,row());
        for t in [0,-1,float('nan')]:
            with self.assertRaises(ValueError): s.update(t,row())
    def test_end_and_accounting(self):
        s=SessionTracker(); s.update(0,row()); s.update(.1,row()); s.update(.2,row('UNCERTAIN')); s.update(1,row()); a=s.finish(); self.assertAlmostEqual(a['accounting_error_s'],0); self.assertEqual(a,s.finish());
        with self.assertRaises(RuntimeError): s.update(2,row())
    def test_replay(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'pred.csv'; rows=[]
            for rec,state in [('R1','READING'),('R2','UNCERTAIN')]:
                for i,t in enumerate([0,.1,.2,1.]): rows.append(dict(participant_id='P1',recording_id=rec,frame_id=i,timestamp=t,experiment='hysteresis',threshold=.6,expected_state=state,**row()))
            with p.open('w',newline='') as f:
                w=csv.DictWriter(f,fieldnames=list(rows[0])); w.writeheader(); w.writerows(rows)
            report=run(p,Path(d)/'out'); self.assertEqual(report['recordings'],2); self.assertAlmostEqual(report['totals']['reading_s'],.4); self.assertAlmostEqual(report['totals']['false_reading_s'],.2); self.assertAlmostEqual(report['totals']['gap_s'],1.6)

if __name__=='__main__': unittest.main()
