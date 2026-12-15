import unittest
import cv2
import numpy as np
from src.features.head_pose import HeadPoseEstimator, MODEL_POINTS, INDICES


def rotation(pitch, yaw, roll):
    x, y, z = np.radians([pitch, yaw, roll])
    Rx = np.array([[1,0,0],[0,np.cos(x),-np.sin(x)],[0,np.sin(x),np.cos(x)]])
    Ry = np.array([[np.cos(y),0,np.sin(y)],[0,1,0],[-np.sin(y),0,np.cos(y)]])
    Rz = np.array([[np.cos(z),-np.sin(z),0],[np.sin(z),np.cos(z),0],[0,0,1]])
    return Rz @ Ry @ Rx


def synthetic(R):
    K = np.array([[640.,0,320],[0,640,240],[0,0,1]])
    rvec, _ = cv2.Rodrigues(R)
    points, _ = cv2.projectPoints(MODEL_POINTS, rvec, np.array([0.,0,1800]), K, np.zeros(4))
    landmarks = np.zeros((478,2))
    landmarks[INDICES] = points.reshape(-1,2)
    return {"face_detected":True,"landmarks_pixel":landmarks}


class TestHeadPose(unittest.TestCase):
    def test_known_rotations(self):
        for angles in [(0,0,0), (20,0,0), (0,-25,0), (0,0,15), (15,20,-10)]:
            with self.subTest(angles=angles):
                result = HeadPoseEstimator().estimate(synthetic(rotation(*angles)), (480,640,3))
                self.assertTrue(result["valid"], result["reason"])
                np.testing.assert_allclose(result["raw_angles"], angles, atol=1e-4)
                self.assertLess(result["rmse_px"], 1e-4)

    def test_calibration(self):
        e = HeadPoseEstimator()
        R = rotation(12, -8, 5)
        e.calibrate([R] * 15)
        result = e.estimate(synthetic(R), (480,640,3))
        np.testing.assert_allclose(result["relative_angles"], [0,0,0], atol=1e-4)
        moved = e.estimate(synthetic(rotation(20, 0, 0) @ R), (480,640,3))
        np.testing.assert_allclose(moved["relative_angles"], [20,0,0], atol=1e-4)

    def test_missing_face(self):
        result = HeadPoseEstimator().estimate({"face_detected": False}, (480,640,3))
        self.assertFalse(result["valid"])
        self.assertIsNone(result["raw_angles"])

    def test_small_face(self):
        detection = synthetic(np.eye(3))
        detection["landmarks_pixel"] *= 0.01
        result = HeadPoseEstimator().estimate(detection, (480,640,3))
        self.assertEqual(result["reason"], "SMALL_FACE")


if __name__ == '__main__':
    unittest.main()
