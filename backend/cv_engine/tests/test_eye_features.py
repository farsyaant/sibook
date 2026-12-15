import unittest
import numpy as np
from src.features.eye_features import EyeFeatureExtractor, EYES

SHAPE=(480,640,3)
def sample(aperture=12, iris=(.5,.5), roll=0):
    p=np.zeros((478,2))
    for (idx,c),origin in zip(EYES.values(),[(100,180),(300,180)]):
        pts=np.array([[0,0],[10,-aperture/2],[30,-aperture/2],[40,0],[30,aperture/2],[10,aperture/2]])
        q=np.array([40*iris[0],aperture*(iris[1]-.5)])
        R=np.array([[np.cos(roll),-np.sin(roll)],[np.sin(roll),np.cos(roll)]])
        p[idx]=pts@R.T+origin; p[c]=q@R.T+origin
    return {'face_detected':True,'landmarks_pixel':p}
class EyeTests(unittest.TestCase):
    def setUp(self): self.e=EyeFeatureExtractor()
    def test_open(self):
        r=self.e.extract(sample(),SHAPE)
        self.assertAlmostEqual(r['ear_mean'],.3); self.assertTrue(r['both_iris_valid'])
        self.assertAlmostEqual(r['iris_h_mean'],.5); self.assertAlmostEqual(r['iris_v_mean'],.5)
    def test_roll_invariance(self):
        r=self.e.extract(sample(iris=(.7,.3),roll=.45),SHAPE)
        self.assertAlmostEqual(r['iris_h_mean'],.7); self.assertAlmostEqual(r['iris_v_mean'],.3)
    def test_low_ear(self):
        r=self.e.extract(sample(aperture=2),SHAPE)
        self.assertTrue(r['both_ear_valid']); self.assertFalse(r['both_iris_valid']); self.assertIsNone(r['iris_h_mean'])
    def test_missing_face(self):
        r=self.e.extract({'face_detected':False},SHAPE)
        self.assertIsNone(r['ear_mean']); self.assertEqual(r['right']['reason'],'NO_FACE')
    def test_invalid_iris(self):
        r=self.e.extract(sample(iris=(1.6,.5)),SHAPE)
        self.assertTrue(r['both_ear_valid']); self.assertFalse(r['both_iris_valid'])
    def test_one_eye_invalid(self):
        d=sample(); d['landmarks_pixel'][33]=[-1,0]
        r=self.e.extract(d,SHAPE)
        self.assertFalse(r['right']['ear_valid']); self.assertTrue(r['left']['ear_valid']); self.assertIsNone(r['ear_mean'])
    def test_small_eye(self):
        d=sample(); idx,_=EYES['right']; d['landmarks_pixel'][idx]=[100,100]
        r=self.e.extract(d,SHAPE); self.assertEqual(r['right']['reason'],'SMALL_EYE')
if __name__=='__main__': unittest.main()
