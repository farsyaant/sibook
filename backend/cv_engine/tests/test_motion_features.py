import unittest
import cv2
import numpy as np
from src.features.motion_features import MotionExtractor, angle_delta, sparse_flow


def sample(dx=0, visible=True, valid=True, ear=.25, iris=.5, yaw=0):
    frame=np.zeros((160,200,3), np.uint8)
    points=np.tile([100.,80.],(478,1)); points[33]=[70,60]; points[263]=[130,60]
    points[:,0]+=dx
    face=dict(face_detected=visible,landmarks_pixel=points,bounding_box=(50,30,150,130))
    pose=dict(valid=valid,raw_angles=[0,yaw,0],rotation=cv2.Rodrigues(np.array([0.,np.radians(yaw),0.]))[0])
    eye=dict(ear_valid=True,iris_valid=iris is not None,ear=ear,iris_h=iris,iris_v=iris)
    return frame,face,pose,dict(right=eye,left=eye)

class MotionTests(unittest.TestCase):
    def test_translation(self):
        m=MotionExtractor(use_lk=False); m.extract(*sample(),0)
        r,_=m.extract(*sample(dx=6),.1)
        self.assertAlmostEqual(r['landmark_speed_norm_s'],1)
        self.assertAlmostEqual(r['face_center_speed_norm_s'],1)
        self.assertAlmostEqual(r['face_shape_speed_norm_s'],0)
    def test_static(self):
        m=MotionExtractor(use_lk=False); m.extract(*sample(),0)
        r,_=m.extract(*sample(),.1); self.assertEqual(r['landmark_speed_norm_s'],0)
    def test_gap(self):
        m=MotionExtractor(use_lk=False); m.extract(*sample(),0)
        r,_=m.extract(*sample(dx=6),.5); self.assertEqual(r['motion_status'],'GAP_OR_SHAPE'); self.assertIsNone(r['landmark_speed_norm_s'])
    def test_missing_face(self):
        m=MotionExtractor(use_lk=False); m.extract(*sample(),0)
        r,_=m.extract(*sample(visible=False),.1); self.assertEqual(r['motion_status'],'NO_FACE')
        r,_=m.extract(*sample(),.2); self.assertEqual(r['motion_status'],'WARMUP')
    def test_partial(self):
        m=MotionExtractor(use_lk=False); m.extract(*sample(valid=False,iris=None),0)
        r,_=m.extract(*sample(valid=True,ear=.2),.1)
        self.assertAlmostEqual(r['right_ear_delta_s'],-.5); self.assertIsNone(r['right_iris_h_delta_s']); self.assertFalse(r['pose_motion_valid'])
    def test_rotation(self):
        m=MotionExtractor(use_lk=False); m.extract(*sample(yaw=179),0)
        r,_=m.extract(*sample(yaw=-179),.1)
        self.assertAlmostEqual(r['yaw_speed_deg_s'],20); self.assertAlmostEqual(r['rotation_speed_deg_s'],20)
    def test_discontinuity(self):
        m=MotionExtractor(use_lk=False); m.extract(*sample(),0)
        r,_=m.extract(*sample(dx=65),.1); self.assertEqual(r['motion_status'],'FACE_DISCONTINUITY')
    def test_flow(self):
        rng=np.random.default_rng(42); old=rng.integers(0,256,(160,200),dtype=np.uint8)
        new=cv2.warpAffine(old,np.float32([[1,0,3],[0,1,4]]),(200,160))
        r,_=sparse_flow(old,new,(30,30,160,130),50,.1)
        self.assertEqual(r['lk_status'],'OK'); self.assertAlmostEqual(r['lk_speed_px_s'],50,delta=1)
    def test_no_corners(self):
        a=np.zeros((160,200),np.uint8); r,_=sparse_flow(a,a,(10,10,120,120),50,.1)
        self.assertEqual(r['lk_status'],'NO_CORNERS'); self.assertIsNone(r['lk_speed_norm_s'])

if __name__=='__main__': unittest.main()
