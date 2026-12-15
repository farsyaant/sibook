import unittest
import tempfile
import subprocess
import sys
import json
from pathlib import Path
from src.features.rule_classifier import classify, RuleConfig
from src.features.feature_fusion import META, FEATURES, feature_row, write_csv
from main_stage9 import metrics

BASE=dict(brightness=120,contrast=40,dark_ratio=.1,bright_ratio=.01,face_detected=1,object_available=1,object_age_s=.2,person_detected=1,person_count=1,book_detected=0,pose_valid=1,pitch=25,yaw=2,roll=0,both_iris_valid=1,iris_v_mean=.7,landmark_motion_valid=1,landmark_speed_norm_s=.1)
class Tests(unittest.TestCase):
    def check(self,state,**kwargs):
        self.assertEqual(classify({**BASE,**kwargs})['predicted_state'],state)
    def test_book_reading(self): self.check('READING',book_detected=1,both_iris_valid=0,landmark_motion_valid=0)
    def test_no_book(self): self.check('READING')
    def test_book_only(self): self.check('UNCERTAIN',book_detected=1,pose_valid=0,both_iris_valid=0)
    def test_phone_only(self): self.check('UNCERTAIN',phone_detected=1,pose_valid=0,both_iris_valid=0)
    def test_dark(self): self.check('UNCERTAIN',brightness=0,face_detected=0,person_detected=0)
    def test_away(self): self.check('ABSENT',face_detected=0,person_detected=0,person_count=0)
    def test_stale(self): self.check('UNCERTAIN',face_detected=0,person_detected=0,object_age_s=2)
    def test_missing(self): self.check('UNCERTAIN',face_detected=None,person_detected=None)
    def test_occluded(self): self.check('UNCERTAIN',face_detected=0)
    def test_multiple(self): self.check('UNCERTAIN',person_count=2)
    def test_invalid_pose(self): self.check('UNCERTAIN',pose_valid=0)
    def test_config(self):
        with self.assertRaises(ValueError): RuleConfig(min_reading_score=10)
    def test_raw_and_fused(self):
        r={k:None for k in FEATURES}; r.update(BASE,object_status='CACHED',lk_status='OK',right_ear_valid=0,left_ear_valid=0,right_iris_valid=1,left_iris_valid=1)
        self.assertEqual(classify(feature_row(r)),classify(BASE))
    def test_offline(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp); rows=[]
            for i,(state,activity,pres,read,over) in enumerate([('READING','READ_PHYSICAL',1,1,{}),('UNCERTAIN','IDLE',1,0,dict(pose_valid=0,both_iris_valid=0)),('ABSENT','AWAY',0,None,dict(face_detected=0,person_detected=0,person_count=0))]):
                row=dict.fromkeys(META+FEATURES); row.update(BASE,**over) if not over else row.update({**BASE,**over})
                row.update(participant_id='P001',recording_id=f'R{i}',segment_id=f'S{i}',frame_id=i+1,timestamp=1,split='train',activity=activity,presence_target=pres,reading_target=read,expected_state=state)
                rows.append(row)
            write_csv(p/'data.csv',META+FEATURES,rows)
            run=subprocess.run([sys.executable,'main_stage9.py','--dataset',str(p/'data.csv'),'--output-dir',str(p/'out')],capture_output=True,text=True)
            self.assertEqual(run.returncode,0,run.stderr)
            report=json.loads((p/'out/rule_report.json').read_text()); self.assertEqual(report['accuracy'],1); self.assertEqual(report['macro_f1'],1)
            self.assertTrue((p/'out/activity_feature_stats.csv').exists())
if __name__=='__main__': unittest.main()
