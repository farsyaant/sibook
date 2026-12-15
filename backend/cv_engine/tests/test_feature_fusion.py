import tempfile
import unittest
from pathlib import Path
from src.features.feature_fusion import (FEATURES, GROUPS, SOURCE_REQUIRED, MANIFEST_FIELDS,
    build, save, feature_row, labels, write_csv)


class FusionTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(); self.root=Path(self.tmp.name)
    def tearDown(self): self.tmp.cleanup()
    def log(self, name, offset=0, conf=.25):
        fields=sorted(SOURCE_REQUIRED); rows=[]
        for i in range(80):
            r=dict.fromkeys(fields,''); r.update(frame_id=i+1,timestamp=i/10,mode='original',
                object_target_fps=2,object_conf=conf,object_imgsz=640,lk_enabled=1,motion_max_gap_s=.35,
                face_detected=1,face_area_ratio=.2,pose_valid=1,pitch=offset,brightness=100,
                object_status='FRESH',object_age_s=0,person_detected=0,lk_status='OK',motion_dt_s=.1,
                right_ear_valid=1,right_ear=.25)
            rows.append(r)
        write_csv(self.root/name,fields,rows)
        return name
    def manifest(self, data):
        rows=[]
        for p,rec,path,split in data:
            for start,end,activity in [(0,2,'READ_PHYSICAL'),(2,4,'IDLE'),(4,6,'AWAY'),(6,8,'UNOBSERVABLE')]:
                rows.append(dict(zip(MANIFEST_FIELDS,(p,rec,path,start,end,activity,split))))
        path=self.root/'manifest.csv'; write_csv(path,MANIFEST_FIELDS,rows); return path
    def test_schema(self):
        self.assertEqual(len(FEATURES),69); self.assertEqual(len(set(FEATURES)),69)
        self.assertNotIn('timestamp',FEATURES); self.assertNotIn('pipeline_ms',FEATURES)
    def test_labels(self):
        self.assertEqual(labels('IDLE'),(1,0,'UNCERTAIN'))
        self.assertEqual(labels('AWAY'),(0,None,'ABSENT'))
        self.assertEqual(labels('UNOBSERVABLE'),(None,None,'UNCERTAIN'))
    def test_missing_not_zero(self):
        r=dict.fromkeys(SOURCE_REQUIRED,''); r.update(object_status='STALE',person_detected='0',pose_valid='0',pitch='0',lk_status='DISABLED')
        f=feature_row(r); self.assertIsNone(f['person_detected']); self.assertIsNone(f['pitch']); self.assertEqual(f['object_available'],0)
        r['object_status']='FRESH'; self.assertEqual(feature_row(r)['person_detected'],0)
    def test_pilot_and_export(self):
        m=self.manifest([('P1','R1',self.log('a.csv'),'train')]); rows,missing,report=build(m,self.root,True)
        self.assertEqual(len(rows),40); self.assertEqual(len(missing),69); self.assertTrue(report['pilot']); self.assertEqual(report['dropped']['boundary_guard'],40)
        self.assertEqual(sum(r['reading_target'] is not None for r in rows),20)
        out=self.root/'out'; save(out,rows,missing,report); self.assertTrue((out/'feature_schema.json').is_file())
    def test_split(self):
        m=self.manifest([(f'P{i}',f'R{i}',self.log(f'{i}.csv',i),s) for i,s in enumerate(('train','validation','test'))]); rows,_,r=build(m,self.root)
        self.assertEqual(r['participants'],3); self.assertEqual(len(rows),120)
    def test_participant_leakage(self):
        m=self.manifest([('P1','R1',self.log('a.csv'),'train'),('P1','R2',self.log('b.csv',1),'test')]);
        with self.assertRaisesRegex(ValueError,'Participant leakage'): build(m,self.root)
    def test_duplicate_content(self):
        m=self.manifest([('P1','R1',self.log('a.csv'),'train'),('P2','R2',self.log('b.csv'),'train')]);
        with self.assertRaisesRegex(ValueError,'Identical CSV'): build(m,self.root,True)
    def test_mixed_config(self):
        m=self.manifest([('P1','R1',self.log('a.csv'),'train'),('P2','R2',self.log('b.csv',1,.35),'train')]);
        with self.assertRaisesRegex(ValueError,'Mixed extraction'): build(m,self.root,True)
    def test_history_guard(self):
        self.log('a.csv'); path=self.root/'a.csv'
        import csv
        with path.open() as f: rows=list(csv.DictReader(f))
        rows[28]['object_age_s']=1.0
        write_csv(path,sorted(SOURCE_REQUIRED),rows)
        m=self.manifest([('P1','R1','a.csv','train')]); _,_,r=build(m,self.root,True)
        self.assertEqual(r['dropped']['history_crosses_boundary'],1)

if __name__=='__main__': unittest.main()
