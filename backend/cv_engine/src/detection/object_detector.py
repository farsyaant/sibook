"""Local COCO object detection and timestamp-aware result caching."""
import math
from collections import Counter
import cv2

CLASSES = {0: 'person', 73: 'book', 67: 'phone', 63: 'laptop'}
EXPECTED = {0:'person',73:'book',67:'cell phone',63:'laptop'}

class ObjectDetector:
    def __init__(self, model_path='models/pretrained/yolo11n.pt', confidence=.35,
                 imgsz=416, device='cpu'):
        from ultralytics import YOLO
        self.model = YOLO(str(model_path))
        if self.model.task != 'detect' or any(self.model.names.get(k) != v for k,v in EXPECTED.items()):
            raise ValueError('Expected a COCO-trained detection model')
        self.confidence, self.imgsz, self.device = confidence, imgsz, device

    def detect(self, frame):
        result = self.model.predict(source=frame, imgsz=self.imgsz, conf=self.confidence,
                                    iou=.5, classes=list(CLASSES), device=self.device,
                                    verbose=False, save=False)[0]
        if result.boxes is None:
            return []
        return parse_boxes(result.boxes.xyxy.cpu().numpy(), result.boxes.conf.cpu().numpy(),
                           result.boxes.cls.cpu().numpy(), frame.shape)

def parse_boxes(boxes, scores, classes, shape):
    h,w = shape[:2]
    out=[]
    for box,score,cls in zip(boxes,scores,classes):
        if not all(math.isfinite(float(x)) for x in [*box,score,cls]):
            continue
        cls=int(cls)
        if cls not in CLASSES: continue
        x1,y1,x2,y2=map(float,box)
        x1,x2=max(0,min(w,x1)),max(0,min(w,x2))
        y1,y2=max(0,min(h,y1)),max(0,min(h,y2))
        if x2<=x1 or y2<=y1: continue
        out.append(dict(label=CLASSES[cls],confidence=float(score),bbox=(x1,y1,x2,y2),
                        area_ratio=(x2-x1)*(y2-y1)/(w*h)))
    return out

class ObjectCache:
    def __init__(self,max_age=0.75):
        if not math.isfinite(max_age) or max_age<=0: raise ValueError('Invalid max_age')
        self.max_age=max_age
        self.t=None
        self.boxes=None

    def update(self,t,boxes):
        self.t=t
        self.boxes=list(boxes)

    def clear(self):
        self.t=self.boxes=None

    def get(self,t):
        if self.t is None: return 'STALE',None,None
        age=t-self.t
        if age<0 or age>self.max_age: return 'STALE',age,None
        return ('FRESH' if age==0 else 'CACHED'),age,self.boxes

def object_features(boxes):
    out={}
    for label in CLASSES.values():
        group=None if boxes is None else [b for b in boxes if b['label']==label]
        out.update({f'{label}_detected':None if group is None else int(bool(group)),
                    f'{label}_count':None if group is None else len(group),
                    f'{label}_confidence':None if group is None else max((b['confidence'] for b in group),default=0.0),
                    f'{label}_area_ratio':None if group is None else max((b['area_ratio'] for b in group),default=0.0)})
    return out

def draw_objects(frame,boxes,status):
    if boxes is None: return frame
    colors={'person':(0,200,0),'book':(0,180,255),'phone':(255,100,200),'laptop':(255,180,0)}
    h,w=frame.shape[:2]
    for b in boxes:
        x1,y1,x2,y2=map(int,b['bbox']); x2=min(w-1,x2); y2=min(h-1,y2)
        color=colors[b['label']] if status=='FRESH' else (170,170,170)
        cv2.rectangle(frame,(x1,y1),(x2,y2),color,2 if status=='FRESH' else 1)
        cv2.putText(frame,f"{b['label']} {b['confidence']:.2f}"+(' cached' if status=='CACHED' else ''),
                    (x1,max(14,y1-5)),cv2.FONT_HERSHEY_SIMPLEX,.45,color,1,cv2.LINE_AA)
    return frame
