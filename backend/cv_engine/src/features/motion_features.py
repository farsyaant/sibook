"""Local, pairwise motion features; no identity recognition or activity decision."""
import math
import cv2
import numpy as np

ANCHORS = [1, 4, 6, 10, 33, 133, 152, 168, 263, 362, 234, 454]
SIDES = ('right', 'left')
FEATURES = ['motion_dt_s', 'motion_status', 'landmark_motion_valid',
            'landmark_speed_norm_s', 'face_center_speed_norm_s', 'face_shape_speed_norm_s',
            'pose_motion_valid', 'pitch_speed_deg_s', 'yaw_speed_deg_s', 'roll_speed_deg_s',
            'rotation_speed_deg_s', 'lk_status', 'lk_seed_count', 'lk_valid_count',
            'lk_valid_ratio', 'lk_speed_px_s', 'lk_speed_norm_s']
for side in SIDES:
    FEATURES += [f'{side}_ear_delta_s', f'{side}_iris_h_delta_s', f'{side}_iris_v_delta_s']


def finite(x):
    return x is not None and np.isfinite(x).all()


def angle_delta(a, b):
    return (np.asarray(b)-np.asarray(a)+180.) % 360. - 180.


def face_points(detection, shape):
    if not detection.get('face_detected'):
        return None
    p = detection.get('landmarks_pixel')
    if p is None or len(p) <= max(ANCHORS):
        return None
    p = np.asarray(p[ANCHORS], dtype=np.float64)
    h, w = shape[:2]
    if p.shape != (len(ANCHORS), 2) or not finite(p):
        return None
    if not ((p[:,0]>=0)&(p[:,0]<w)&(p[:,1]>=0)&(p[:,1]<h)).all():
        return None
    # Distance between outer eye corners, in pixels.
    scale = float(np.linalg.norm(p[ANCHORS.index(33)]-p[ANCHORS.index(263)]))
    return (p, scale) if scale >= 25 else None


def sparse_flow(old, new, bbox, scale, dt, fb_threshold=1.5):
    out = dict(lk_status='NO_CORNERS', lk_seed_count=0, lk_valid_count=0,
               lk_valid_ratio=None, lk_speed_px_s=None, lk_speed_norm_s=None)
    h,w = old.shape
    x1,y1,x2,y2 = map(int,bbox)
    x1,x2 = np.clip([x1,x2],0,w); y1,y2 = np.clip([y1,y2],0,h)
    if x2<=x1 or y2<=y1: return out, []
    mask=np.zeros_like(old); mask[y1:y2,x1:x2]=255
    p0=cv2.goodFeaturesToTrack(old, maxCorners=60, qualityLevel=.01, minDistance=5, mask=mask, blockSize=5)
    if p0 is None: return out, []
    n=len(p0); out['lk_seed_count']=n; out['lk_valid_ratio']=0.
    params=dict(winSize=(21,21), maxLevel=3,
                criteria=(cv2.TERM_CRITERIA_EPS|cv2.TERM_CRITERIA_COUNT,30,.01))
    out['lk_status']='LOW_TRACK_SUPPORT'
    p1,s1,_=cv2.calcOpticalFlowPyrLK(old,new,p0,None,**params)
    if p1 is None or s1 is None: return out, []
    a=p0.reshape(-1,2); b=p1.reshape(-1,2)
    good=(s1.ravel()==1)&np.isfinite(b).all(axis=1)&(b[:,0]>=0)&(b[:,0]<w)&(b[:,1]>=0)&(b[:,1]<h)
    a,b=a[good],b[good]
    if len(a)==0: return out, []
    back,s2,_=cv2.calcOpticalFlowPyrLK(new,old,b.reshape(-1,1,2).copy(),None,**params)
    if back is None or s2 is None: return out, []
    back=back.reshape(-1,2)
    good=(s2.ravel()==1)&np.isfinite(back).all(axis=1)&(np.linalg.norm(back-a,axis=1)<=fb_threshold)
    a,b=a[good],b[good]
    out.update(lk_valid_count=len(a),lk_valid_ratio=len(a)/n)
    if len(a)<5 or len(a)/n<.4: return out, []
    speed=float(np.median(np.linalg.norm(b-a,axis=1))/dt)
    out.update(lk_status='OK',lk_speed_px_s=speed,lk_speed_norm_s=speed/scale)
    return out, list(zip(a,b))


class MotionExtractor:
    def __init__(self, max_gap=.35, use_lk=True):
        if not math.isfinite(max_gap) or max_gap<=0: raise ValueError('Invalid motion gap')
        self.max_gap=max_gap; self.use_lk=use_lk; self.prev=None

    def reset(self): self.prev=None

    def extract(self, frame, detection, pose, eyes, t):
        out=dict.fromkeys(FEATURES)
        out.update(motion_status='NO_FACE', landmark_motion_valid=0, pose_motion_valid=0,
                   lk_status='UNAVAILABLE' if self.use_lk else 'DISABLED')
        if not math.isfinite(t): self.reset(); out['motion_status']='INVALID_TIME'; return out, []
        if not detection.get('face_detected'):
            self.reset(); return out, []
        data=face_points(detection,frame.shape)
        gray=cv2.cvtColor(frame,cv2.COLOR_BGR2GRAY) if self.use_lk else None
        bbox=detection.get('bounding_box')
        angles=pose.get('raw_angles') if pose.get('valid') else None
        rot=pose.get('rotation') if pose.get('valid') else None
        eye_values={}
        for side in SIDES:
            e=eyes[side]
            for k in ('ear','iris_h','iris_v'):
                v=e.get(k) if e.get('ear_valid' if k=='ear' else 'iris_valid') else None
                eye_values[f'{side}_{k}']=float(v) if finite(v) else None
        cur=dict(t=t,shape=frame.shape[:2],data=data,gray=gray,bbox=bbox,
                 angles=np.array(angles) if finite(angles) else None,
                 rot=np.array(rot) if finite(rot) else None, eyes=eye_values)
        old=self.prev; self.prev=cur
        if old is None: out['motion_status']='WARMUP'; return out, []
        dt=t-old['t']; out['motion_dt_s']=dt
        if dt<=0 or dt>self.max_gap or cur['shape']!=old['shape']:
            out['motion_status']='GAP_OR_SHAPE'; return out, []
        # Reject obvious discontinuity in visible face location; not identity tracking.
        if data is not None and old['data'] is not None:
            p,s=data; q,s0=old['data']; norm=(s+s0)/2
            center=np.linalg.norm(p.mean(0)-q.mean(0))/norm
            if center>1.0 or max(s/s0,s0/s)>1.8:
                out['motion_status']='FACE_DISCONTINUITY'; return out, []
            out.update(landmark_motion_valid=1,
                       landmark_speed_norm_s=float(np.median(np.linalg.norm(p-q,axis=1))/norm/dt),
                       face_center_speed_norm_s=float(center/dt),
                       face_shape_speed_norm_s=float(np.median(np.linalg.norm((p-p.mean(0))/s-(q-q.mean(0))/s0,axis=1))/dt))
        out['motion_status']='OK' if out['landmark_motion_valid'] else 'PARTIAL'
        if cur['angles'] is not None and old['angles'] is not None:
            out.update(zip(('pitch_speed_deg_s','yaw_speed_deg_s','roll_speed_deg_s'),map(float,angle_delta(old['angles'],cur['angles'])/dt)))
            out['pose_motion_valid']=1
        if cur['rot'] is not None and old['rot'] is not None:
            R=cur['rot']@old['rot'].T
            out['rotation_speed_deg_s']=float(np.degrees(np.arccos(np.clip((np.trace(R)-1)/2,-1,1)))/dt)
        for k,v in eye_values.items():
            if v is not None and old['eyes'][k] is not None: out[k+'_delta_s']=(v-old['eyes'][k])/dt
        arrows=[]
        if self.use_lk and data is not None and old['data'] is not None and old['bbox'] is not None:
            lk,arrows=sparse_flow(old['gray'],gray,old['bbox'],(data[1]+old['data'][1])/2,dt)
            out.update(lk)
        return out,arrows


def draw_motion(frame, arrows):
    for a,b in arrows:
        cv2.arrowedLine(frame,tuple(np.rint(a).astype(int)),tuple(np.rint(b).astype(int)),(255,220,60),1,cv2.LINE_AA,tipLength=.3)
    return frame
