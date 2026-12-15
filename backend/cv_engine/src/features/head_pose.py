import cv2
import numpy as np

INDICES = [1, 152, 33, 263, 61, 291]
MODEL_POINTS = np.array([
    [0, 0, 0], [0, 330, 65], [-225, -170, 135],
    [225, -170, 135], [-150, 150, 125], [150, 150, 125]
], dtype=np.float64)


def rotation_to_angles(R):
    """Euler angles in degrees, R = Rz(roll) @ Ry(yaw) @ Rx(pitch)."""
    sy = np.hypot(R[0, 0], R[1, 0])
    if sy > 1e-6:
        pitch = np.arctan2(R[2, 1], R[2, 2])
        yaw = np.arctan2(-R[2, 0], sy)
        roll = np.arctan2(R[1, 0], R[0, 0])
    else:
        pitch = np.arctan2(-R[1, 2], R[1, 1])
        yaw = np.arctan2(-R[2, 0], sy)
        roll = 0.0
    return np.degrees([pitch, yaw, roll])


def mean_rotation(rotations):
    """Project the arithmetic matrix mean onto SO(3)."""
    U, _, Vt = np.linalg.svd(np.mean(rotations, axis=0))
    D = np.eye(3)
    D[2, 2] = np.linalg.det(U @ Vt)
    return U @ D @ Vt


class HeadPoseEstimator:
    def __init__(self, max_normalized_error=0.12, min_eye_span=25):
        self.max_normalized_error = max_normalized_error
        self.min_eye_span = min_eye_span
        self.neutral_rotation = None

    def estimate(self, detection, frame_shape):
        out = {"valid": False, "reason": "NO_FACE",
               "raw_angles": None, "relative_angles": None,
               "rmse_px": None, "normalized_error": None,
               "rotation": None, "axis_pixels": None}
        if not detection.get("face_detected"):
            return out
        landmarks = detection.get("landmarks_pixel")
        if landmarks is None or len(landmarks) <= max(INDICES):
            out["reason"] = "MISSING_LANDMARKS"
            return out
        points = np.ascontiguousarray(landmarks[INDICES], dtype=np.float64)
        h, w = frame_shape[:2]
        if (not np.isfinite(points).all() or
                np.any(points[:, 0] < 0) or np.any(points[:, 0] >= w) or
                np.any(points[:, 1] < 0) or np.any(points[:, 1] >= h)):
            out["reason"] = "LANDMARK_OUTSIDE_FRAME"
            return out
        eye_span = float(np.linalg.norm(points[2] - points[3]))
        if eye_span < self.min_eye_span:
            out["reason"] = "SMALL_FACE"
            return out
        K = np.array([[w, 0, w / 2], [0, w, h / 2], [0, 0, 1]], dtype=np.float64)
        dist = np.zeros((4, 1), dtype=np.float64)
        try:
            ok, rvec, tvec = cv2.solvePnP(MODEL_POINTS, points, K, dist,
                                          flags=cv2.SOLVEPNP_ITERATIVE)
            if not ok:
                out["reason"] = "PNP_FAILED"
                return out
            R, _ = cv2.Rodrigues(rvec)
            depths = (MODEL_POINTS @ R.T + tvec.reshape(1, 3))[:, 2]
            if not np.isfinite(depths).all() or np.any(depths <= 0) or R[2, 2] <= 0:
                out["reason"] = "INVALID_GEOMETRY"
                return out
            projected, _ = cv2.projectPoints(MODEL_POINTS, rvec, tvec, K, dist)
            residual = points - projected.reshape(-1, 2)
            rmse = float(np.sqrt(np.mean(np.sum(residual ** 2, axis=1))))
            error = rmse / eye_span
            out.update(rmse_px=rmse, normalized_error=error)
            if not np.isfinite(error) or error > self.max_normalized_error:
                out["reason"] = "HIGH_REPROJECTION_ERROR"
                return out
            axes = np.array([[0, 0, 0], [150, 0, 0], [0, 150, 0], [0, 0, -150]], dtype=np.float64)
            axis_pixels, _ = cv2.projectPoints(axes, rvec, tvec, K, dist)
        except cv2.error:
            out["reason"] = "PNP_FAILED"
            return out
        raw = rotation_to_angles(R)
        relative = (rotation_to_angles(R @ self.neutral_rotation.T)
                    if self.neutral_rotation is not None else None)
        out.update(valid=True, reason="OK", raw_angles=raw,
                   relative_angles=relative, rotation=R,
                   axis_pixels=axis_pixels.reshape(-1, 2))
        return out

    def calibrate(self, rotations):
        if not rotations:
            raise ValueError("At least one valid rotation is required")
        self.neutral_rotation = mean_rotation(rotations)

    def reset(self):
        self.neutral_rotation = None


def draw_pose(frame, pose):
    display = frame.copy()
    if not pose["valid"]:
        return display
    points = pose["axis_pixels"]
    # Prevent drawing invalid or extremely large coordinates.
    if not np.isfinite(points).all() or np.abs(points).max() > 100000:
        return display
    p = np.rint(points).astype(int)
    origin = tuple(p[0])
    for end, color, name in zip(p[1:], [(0, 0, 255), (0, 220, 0), (255, 80, 0)],
                                ["X", "Y", "-Z"]):
        cv2.arrowedLine(display, origin, tuple(end), color, 2, cv2.LINE_AA, tipLength=0.15)
        cv2.putText(display, name, tuple(end + [4, -4]), cv2.FONT_HERSHEY_SIMPLEX,
                    0.5, color, 1, cv2.LINE_AA)
    return display
