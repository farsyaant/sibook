import unittest, tempfile, csv
from pathlib import Path
from src.features.temporal_analysis import TemporalConfig, TemporalAnalyzer
from main_stage11 import run
from src.features.feature_fusion import META, labels

def d(s=.8):
    return dict(ml_reason='ML_READING' if s>=.5 else 'ML_NONREADING_OR_LOW_SCORE',ml_score=s,ml_presence=1,ml_observable=1)

def gate(reason, presence, observable):
    return dict(ml_reason=reason,ml_score=None,ml_presence=presence,ml_observable=observable)

class TestTemporal(unittest.TestCase):
    def warm(self,method='hysteresis'):
        a=TemporalAnalyzer(TemporalConfig(method=method))
        for i in range(6): r=a.update(i/10,d())
        self.assertEqual(r['temporal_state'],'READING'); return a
    def test_raw(self):
        a=TemporalAnalyzer(TemporalConfig(method='raw'))
        self.assertEqual(a.update(0,d(.59))['temporal_state'],'UNCERTAIN')
        self.assertEqual(a.update(.1,d(.60))['temporal_state'],'READING')
    def test_warmup(self):
        a=TemporalAnalyzer(); self.assertEqual(a.update(0,d())['temporal_reason'],'WARMUP')
        self.assertEqual(a.update(.1,d())['temporal_state'],'UNCERTAIN')
    def test_dip(self):
        for method in ('vote','ema','hysteresis'):
            a=self.warm(method); self.assertEqual(a.update(.6,d(.5))['temporal_state'],'READING')
    def test_sustained_low(self):
        a=self.warm()
        for i in range(6,12): r=a.update(i/10,d(.59))
        self.assertEqual(r['temporal_state'],'UNCERTAIN'); self.assertEqual(r['temporal_reason'],'SUSTAINED_LOW_SCORE')
    def test_gate_interrupt(self):
        for reason in ('QUALITY_INSUFFICIENT','QUALITY_UNKNOWN','MULTIPLE_PERSONS','PERSON_WITHOUT_FACE','PRESENCE_UNKNOWN'):
            a=self.warm(); self.assertEqual(a.update(.6,gate(reason,1,0))['temporal_state'],'UNCERTAIN'); self.assertEqual(a.update(.7,d())['temporal_reason'],'WARMUP')
    def test_absent(self):
        a=self.warm(); g=gate('BOTH_NEGATIVE_PROVISIONAL',0,1)
        self.assertEqual(a.update(.6,g)['temporal_reason'],'ABSENT_PENDING')
        for i in range(7,17): r=a.update(i/10,g)
        self.assertEqual(r['temporal_state'],'ABSENT')
        self.assertEqual(a.update(1.7,d())['temporal_state'],'UNCERTAIN')
    def test_gap(self):
        a=self.warm(); r=a.update(1.1,d()); self.assertEqual(r['temporal_gap_reset'],1); self.assertEqual(r['temporal_state'],'UNCERTAIN')
        self.assertEqual(a.update(1.1,d())['temporal_gap_reset'],1)
    def test_invalid_score(self):
        a=self.warm(); self.assertEqual(a.update(.6,d(float('nan')))['temporal_state'],'UNCERTAIN')
    def test_bad_config(self):
        with self.assertRaises(ValueError): TemporalConfig(threshold=.4)
    def test_replay(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'oof.csv'; rows=[]
            for k,activity in enumerate(('READ_PHYSICAL','IDLE','AWAY')):
                presence,reading,state=labels(activity)
                for i in range(15):
                    dec=d(.85 if k==0 else .2) if k<2 else gate('BOTH_NEGATIVE_PROVISIONAL',0,1)
                    rows.append(dict(participant_id='P1',recording_id=f'R{k}',segment_id=f'S{k}',frame_id=i,timestamp=i/10,split='train',activity=activity,presence_target=presence,reading_target=reading,expected_state=state,model='random_forest',fold=k+1,ml_score_kind='probability_estimate',predicted_state='READING' if k==0 else 'ABSENT' if k==2 else 'UNCERTAIN',**dec))
            with p.open('w',newline='') as f:
                w=csv.DictWriter(f,fieldnames=list(rows[0])); w.writeheader(); w.writerows(rows)
            report=run(p,Path(tmp)/'out'); self.assertEqual(report['frames'],45); self.assertEqual(len(report['experiments']),6); self.assertEqual(report['experiments']['raw_0.60']['accuracy'],1)
            self.assertTrue((Path(tmp)/'out'/'temporal_predictions.csv').exists())

if __name__=='__main__': unittest.main()
