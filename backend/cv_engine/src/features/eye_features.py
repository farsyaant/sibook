"""Local geometric eye features from existing MediaPipe pixel landmarks.
Not gaze tracking, identity recognition, or an attention/reading classifier.
"""
import cv2
import numpy as np

EYES = {'right': ([33,160,158,133,153,144],468),
        'left': ([362,385,387,263,373,380],473)}

class EyeFeatureExtractor:
    def __init__(self, min_width=12., low_ear=0.18, min_aperture=2., iris_margin=0.2):
        self.min_width = min_width
        self.low_ear = low_ear
        self.min_aperture = min_aperture
        self.iris_margin = iris_margin

    def _one(self, pts, shape, indices, center):
        o = dict(ear_valid=False, iris_valid=False, ear=None, iris_h=None, iris_v=None,
                 width_px=None, openness='UNAVAILABLE', reason='MISSING_LANDMARKS',
                 contour=None, iris_point=None)
        if pts is None or len(pts) <= max(indices):
            return o
        p = np.asarray(pts[indices], dtype=float)
        h,w = shape[:2]
        def inside(a):
            return (np.isfinite(a).all() and (a[...,0]>=0).all() and
                    (a[...,0]<w).all() and (a[...,1]>=0).all() and (a[...,1]<h).all())
        if p.shape != (6,2) or not inside(p):
            o['reason']='INVALID_EYE_POINTS'; return o
        span = np.linalg.norm(p[3]-p[0]); o['width_px']=float(span)
        if span < self.min_width:
            o['reason']='SMALL_EYE'; return o
        ear = float((np.linalg.norm(p[1]-p[5])+np.linalg.norm(p[2]-p[4]))/(2*span))
        o.update(ear_valid=True, ear=ear, contour=p, openness='LOW_EAR' if ear<self.low_ear else 'OPEN')
        if ear < self.low_ear:
            o['reason']='LOW_EAR'; return o
        if len(pts)<=center:
            return o
        q = np.asarray(pts[center],dtype=float)
        if not inside(q):
            o['reason']='INVALID_IRIS_POINT'; return o
        # Local eye axes: from image-left corner towards image-right corner,
        # and perpendicular towards lower eyelid. Corrects in-plane roll.
        u=(p[3]-p[0])/span
        v=np.array([-u[1],u[0]])
        top=(p[1]+p[2])/2; bottom=(p[4]+p[5])/2
        aperture=float(np.dot(bottom-top,v))
        if aperture < self.min_aperture:
            o['reason']='SMALL_APERTURE'; return o
        ih=float(np.dot(q-p[0],u)/span)
        iv=float(np.dot(q-top,v)/aperture)
        m=self.iris_margin
        if not (-m<=ih<=1+m and -m<=iv<=1+m):
            o['reason']='IRIS_OUTSIDE_RANGE'; return o
        o.update(iris_valid=True, iris_h=ih, iris_v=iv, iris_point=q, reason='OK')
        return o

    def extract(self, detection, frame_shape):
        pts=detection.get('landmarks_pixel') if detection.get('face_detected') else None
        eyes={k:self._one(pts,frame_shape,*v) for k,v in EYES.items()}
        if not detection.get('face_detected'):
            for eye in eyes.values(): eye['reason']='NO_FACE'
        r,l=eyes['right'],eyes['left']
        def mean(key):
            return (r[key]+l[key])/2 if r[key] is not None and l[key] is not None else None
        return dict(eyes, ear_mean=mean('ear'), iris_h_mean=mean('iris_h'),
                    iris_v_mean=mean('iris_v'), both_ear_valid=r['ear_valid'] and l['ear_valid'],
                    both_iris_valid=r['iris_valid'] and l['iris_valid'])


def draw_eyes(frame, result):
    display=frame.copy()
    for side in EYES:
        eye=result[side]
        if eye['ear_valid']:
            p=np.rint(eye['contour']).astype(np.int32)
            cv2.polylines(display,[p],True,(0,220,255),1,cv2.LINE_AA)
            for point in p: cv2.circle(display,tuple(point),2,(0,220,255),-1)
        if eye['iris_valid']:
            q=tuple(np.rint(eye['iris_point']).astype(int))
            cv2.circle(display,q,4,(255,0,255),-1)
    return display
