import tempfile
import unittest
from pathlib import Path
import numpy as np
from src.features.feature_fusion import FEATURES, labels
from src.features.ml_classifier import V3, NAMES, matrix, make_model, scores, gate, combine, make_bundle, load_bundle, predict_row
from main_stage10 import grouped_folds, run_training, evaluate
import joblib


def row(activity='READ_PHYSICAL', rec='R1', i=0):
    p,y,s=labels(activity)
    r=dict.fromkeys(FEATURES,0.)
    r.update(participant_id='P001',recording_id=rec,segment_id=rec+'s1',frame_id=i+1,timestamp=i/10,split='train',activity=activity,presence_target=p,reading_target=y,expected_state=s,brightness=100.,contrast=40.,sharpness=200.,face_detected=1,person_detected=1,person_count=1,object_available=1,object_age_s=.1,pose_valid=1,pitch=12. if y==1 else 2.,yaw=0,roll=0,both_iris_valid=1,iris_v_mean=.5,landmark_motion_valid=1,landmark_speed_norm_s=.1)
    if activity in ('AWAY','UNOBSERVABLE'):
        r.update(face_detected=0,person_detected=0,person_count=0,pose_valid=0,pitch=None,yaw=None,roll=None)
    if activity=='UNOBSERVABLE': r['brightness']=0
    return r


def data():
    acts=['READ_PHYSICAL','READ_PHYSICAL','READ_DIGITAL','READ_DIGITAL','READ_PAGE_TURN','READ_PAUSE','PHONE_OTHER','TALKING','IDLE','OTHER_VISIBLE','AWAY','UNOBSERVABLE']
    return [row(a,f'R{j:02}',i) for j,a in enumerate(acts) for i in range(12+j)]

class TestML(unittest.TestCase):
    def test_schema_missing(self):
        r=row(); r['pitch']=None
        X=matrix([r]); self.assertEqual(X.shape,(1,69)); self.assertTrue(np.isnan(X[0,FEATURES.index('pitch')]))
    def test_grouping(self):
        rows=data(); folds,groups,y,mode,seed=grouped_folds(rows)
        self.assertEqual(mode,'recording'); self.assertEqual(sorted(np.concatenate([v for _,v in folds]).tolist()),list(range(len(rows))))
        for t,v in folds:
            self.assertFalse(set(groups[t])&set(groups[v])); self.assertTrue({0,1}<=set(y[t])); self.assertTrue({0,1}<=set(y[v]))
    def test_participant_grouping(self):
        rows=[]
        for p in range(6):
            for j,a in enumerate(['READ_PHYSICAL','IDLE','AWAY']):
                r=row(a,f'R{p}_{j}');r['participant_id']=f'P{p}';rows.append(r)
        folds,g,y,mode,_=grouped_folds(rows)
        self.assertEqual(mode,'participant')
        for t,v in folds:self.assertFalse(set(g[t])&set(g[v]))
    def test_quality_gate(self):
        self.assertEqual(combine(gate(row('UNOBSERVABLE')),1.,'logistic',.5)['predicted_state'],'UNCERTAIN')
    def test_presence_gate(self):
        self.assertEqual(combine(gate(row('AWAY')),1.,'logistic',.5)['predicted_state'],'ABSENT')
        r=row();r['person_count']=2
        self.assertEqual(combine(gate(r),1.,'logistic',.5)['predicted_state'],'UNCERTAIN')
    def test_ml_replaces_reading_rules(self):
        r=row();r['pitch']=0;r['iris_v_mean']=.1
        self.assertEqual(gate(r)['predicted_state'],'UNCERTAIN')
        self.assertEqual(combine(gate(r),.9,'logistic',.5)['predicted_state'],'READING')
        self.assertEqual(combine(gate(r),.1,'logistic',.5)['predicted_state'],'UNCERTAIN')
    def test_margin(self):
        g=gate(row());self.assertEqual(combine(g,-.01,'svm',0)['predicted_state'],'UNCERTAIN');self.assertEqual(combine(g,.01,'svm',0)['predicted_state'],'READING')
    def test_four_models_and_roundtrip(self):
        rows=[r for r in data() if r['reading_target'] is not None]; X=matrix(rows); y=np.array([r['reading_target'] for r in rows]); X[:,0]=np.nan
        with tempfile.TemporaryDirectory() as d:
            for name in NAMES:
                with self.subTest(model=name):
                    m=make_model(name,y,jobs=1); m.fit(X,y); s=scores(m,name,X);self.assertTrue(np.isfinite(s).all());self.assertEqual(s.shape,(len(y),))
                    b=make_bundle(name,m,V3,{'P001'}); path=Path(d)/f'{name}.joblib';joblib.dump(b,path); loaded=load_bundle(path)
                    np.testing.assert_allclose(scores(loaded['model'],name,X),s)
                    self.assertIn(predict_row(rows[0],loaded)['predicted_state'],('READING','UNCERTAIN'))
    def test_full_training(self):
        with tempfile.TemporaryDirectory() as d:
            out=Path(d)/'out';r=run_training(data(),out,jobs=1)
            self.assertEqual(set(r['models']),set(NAMES)|{'RB-V3'});self.assertTrue((out/'selected_model.joblib').exists()); self.assertTrue((out/'oof_predictions.csv').exists());self.assertEqual(r['frames'],len(data()))

if __name__=='__main__': unittest.main()
