"""Stage 8: offline feature selection, human annotation and split validation.
Uses Stage 7 CSV output; no camera, model, or image required.
"""
import csv
import hashlib
import json
import math
from collections import Counter, defaultdict
from pathlib import Path

SIDES = ('right', 'left')
OBJECTS = ('person', 'book', 'phone', 'laptop')
GROUPS = {
    'quality': ['brightness','contrast','sharpness','dark_ratio','bright_ratio','quality_warning'],
    'face': ['face_detected','face_area_ratio'],
    'pose': ['pose_valid','pitch','yaw','roll','normalized_error'],
    'eye': [f'{s}_{k}' for s in SIDES for k in ('ear_valid','iris_valid','ear','iris_h','iris_v','width_px')] + ['ear_mean','iris_h_mean','iris_v_mean','both_ear_valid','both_iris_valid'],
    'object': [f'{s}_{k}' for s in OBJECTS for k in ('detected','count','confidence','area_ratio')] + ['object_age_s','object_available'],
    'motion': ['landmark_speed_norm_s','face_center_speed_norm_s','face_shape_speed_norm_s','pitch_speed_deg_s','yaw_speed_deg_s','roll_speed_deg_s','rotation_speed_deg_s'] + [f'{s}_{k}_delta_s' for s in SIDES for k in ('ear','iris_h','iris_v')] + ['lk_seed_count','lk_valid_count','lk_valid_ratio','lk_speed_px_s','lk_speed_norm_s','landmark_motion_valid','pose_motion_valid','lk_available'],
}
FEATURES = [key for group in GROUPS.values() for key in group]
DERIVED = {'object_available','lk_available'}
CONFIG = ['mode','object_target_fps','object_conf','object_imgsz','lk_enabled','motion_max_gap_s']
DIAGNOSTICS = ['object_status','lk_status','motion_status','reason','right_reason','left_reason','motion_dt_s']
SOURCE_REQUIRED = (set(FEATURES)-DERIVED) | set(CONFIG+DIAGNOSTICS+['frame_id','timestamp'])
MANIFEST_FIELDS = ['participant_id','recording_id','csv_path','start_s','end_s','activity','split']
META = ['participant_id','recording_id','segment_id','frame_id','timestamp','split','activity','presence_target','reading_target','expected_state']
SPLITS = ('train','validation','test')
READING = ('READ_PHYSICAL','READ_DIGITAL','READ_PAGE_TURN','READ_PAUSE')
OTHER = ('PHONE_OTHER','TALKING','IDLE','OTHER_VISIBLE')
ACTIVITIES = READING + OTHER + ('AWAY','UNOBSERVABLE','AMBIGUOUS')


def labels(activity):
    if activity in READING: return 1, 1, 'READING'
    if activity in OTHER: return 1, 0, 'UNCERTAIN'
    if activity == 'AWAY': return 0, None, 'ABSENT'
    if activity in ('UNOBSERVABLE','AMBIGUOUS'): return None, None, 'UNCERTAIN'
    raise ValueError(f'Unknown activity: {activity}')


def number(value):
    if value is None or str(value).strip().lower() in ('','none','nan','na','n/a','null'): return None
    if str(value).strip().lower() in ('true','false'): return int(str(value).strip().lower()=='true')
    v=float(value)
    return v if math.isfinite(v) else None


def feature_row(row):
    out={k:number(row[k]) for k in FEATURES if k not in DERIVED}
    out['object_available']=int(row['object_status'] in ('FRESH','CACHED'))
    out['lk_available']=int(row['lk_status']=='OK')
    if not out['object_available']:
        for obj in OBJECTS:
            for key in ('detected','count','confidence','area_ratio'): out[f'{obj}_{key}']=None
    # Accepted angles only; retain normalized_error as a diagnostic quality feature.
    if out['pose_valid'] != 1:
        for k in ('pitch','yaw','roll'): out[k]=None
    for side in SIDES:
        if out[f'{side}_ear_valid']!=1: out[f'{side}_ear']=None
        if out[f'{side}_iris_valid']!=1:
            for k in ('iris_h','iris_v'): out[f'{side}_{k}']=None
    if out['both_ear_valid']!=1: out['ear_mean']=None
    if out['both_iris_valid']!=1:
        out['iris_h_mean']=out['iris_v_mean']=None
    if not out['lk_available']:
        out['lk_speed_px_s']=out['lk_speed_norm_s']=None
    return out


def read_csv(path, required):
    with Path(path).open(newline='',encoding='utf-8-sig') as f:
        reader=csv.DictReader(f)
        headers=reader.fieldnames or []
        missing=set(required)-set(headers)
        if missing: raise ValueError(f'{path}: missing columns: {sorted(missing)}')
        if len(headers)!=len(set(headers)): raise ValueError(f'{path}: duplicate headers')
        rows=list(reader)
        if any(None in r or any(v is None for v in r.values()) for r in rows): raise ValueError(f'{path}: malformed CSV row')
        return rows


def get_segments(manifest, root, pilot=False):
    rows=read_csv(manifest,MANIFEST_FIELDS)
    if not rows: raise ValueError('Manifest is empty')
    participants={}; recordings={}; paths={}; by_recording=defaultdict(list)
    for i,r in enumerate(rows,2):
        p,rec,split,activity=(r[k].strip() for k in ('participant_id','recording_id','split','activity'))
        if not p or not rec or split not in SPLITS or activity not in ACTIVITIES:
            raise ValueError(f'Manifest row {i}: invalid ID, split or activity')
        if pilot and split!='train': raise ValueError('Pilot mode expects train-only data')
        if p in participants and participants[p]!=split: raise ValueError(f'Participant leakage: {p}')
        participants[p]=split
        path=(Path(root)/r['csv_path'].strip()).resolve()
        if not path.is_file(): raise ValueError(f'Missing Stage 7 CSV: {path}')
        key=(p,split,path)
        if rec in recordings and recordings[rec]!=key: raise ValueError(f'Recording {rec} must use one participant, split and CSV')
        if path in paths and paths[path]!=rec: raise ValueError(f'One CSV cannot be multiple recordings: {path}')
        recordings[rec]=key; paths[path]=rec
        start=number(r['start_s']); end=number(r['end_s'])
        if start is None or end is None or not 0<=start<end: raise ValueError(f'Manifest row {i}: invalid segment interval')
        by_recording[rec].append(dict(start=start,end=end,activity=activity,segment_id=f'{rec}_s{i-1:03d}'))
    if not pilot and set(participants.values())!=set(SPLITS): raise ValueError('All three splits required; use --pilot for train-only debugging')
    for rec,segments in by_recording.items():
        segments.sort(key=lambda s:s['start'])
        for a,b in zip(segments,segments[1:]):
            if b['start']<a['end']: raise ValueError(f'Overlapping segments: {rec}')
    hashes={}
    for path,rec in paths.items():
        digest=hashlib.sha256(path.read_bytes()).hexdigest()
        if digest in hashes: raise ValueError(f'Identical CSV content in recordings {hashes[digest]} and {rec}')
        hashes[digest]=rec
    return participants,recordings,by_recording


def build(manifest, root='.', pilot=False, guard_start=.75, guard_end=.25):
    if not all(math.isfinite(x) and x>=0 for x in (guard_start,guard_end)): raise ValueError('Guards must be finite and nonnegative')
    participants,records,segments=get_segments(manifest,root,pilot)
    result=[]; dropped=Counter(); signature=None; warnings=[]
    for rec,(participant,split,path) in records.items():
        rows=read_csv(path,SOURCE_REQUIRED)
        if not rows: raise ValueError(f'Empty Stage 7 CSV: {path}')
        times=[number(r['timestamp']) for r in rows]; ids=[number(r['frame_id']) for r in rows]
        if any(t is None or t<0 for t in times) or any(b<=a for a,b in zip(times,times[1:])): raise ValueError(f'Invalid/non-increasing timestamps: {path}')
        if any(x is None or x<1 or x!=int(x) for x in ids) or any(b<=a for a,b in zip(ids,ids[1:])): raise ValueError(f'Invalid/non-increasing frame IDs: {path}')
        sig=tuple(r for r in [rows[0]['mode']] + [number(rows[0][k]) for k in CONFIG[1:]])
        if any(v is None for v in sig) or sig[1]<=0 or sig[-1]<=0: raise ValueError(f'Invalid configuration: {path}')
        if signature is None: signature=sig
        elif sig!=signature: raise ValueError(f'Mixed extraction settings: {path}')
        if any(tuple([r['mode']]+[number(r[k]) for k in CONFIG[1:]])!=sig for r in rows): raise ValueError(f'Configuration changes within recording: {path}')
        # The last sampled timestamp may precede the annotated end by a fraction of a second.
        if any(s['end']>times[-1]+.5 or s['start']<max(0,times[0]-.5) for s in segments[rec]): raise ValueError(f'Annotation outside sampled time range: {rec}')
        # Cached objects and pairwise motion must not refer to the prior activity.
        pos=0; used=Counter()
        for row,t,frame_id in zip(rows,times,ids):
            while pos<len(segments[rec]) and t>=segments[rec][pos]['end']: pos+=1
            if pos==len(segments[rec]) or t<segments[rec][pos]['start']:
                dropped['unannotated']+=1; continue
            s=segments[rec][pos]
            if t<s['start']+guard_start or t>=s['end']-guard_end:
                dropped['boundary_guard']+=1; continue
            # Additional exact checks for temporal history even with custom cache/gap settings.
            age=number(row['object_age_s']); dt=number(row['motion_dt_s'])
            if (age is not None and age>=0 and t-age < s['start']-0.0002) or (dt is not None and dt>0 and t-dt<s['start']-0.0002):
                dropped['history_crosses_boundary']+=1; continue
            pres,read,state=labels(s['activity'])
            item=dict(participant_id=participant,recording_id=rec,segment_id=s['segment_id'],frame_id=int(frame_id),timestamp=t,split=split,activity=s['activity'],presence_target=pres,reading_target=read,expected_state=state)
            item.update(feature_row(row)); result.append(item); used[s['segment_id']]+=1
        if any(not used[s['segment_id']] for s in segments[rec]): raise ValueError(f'Segment has no retained frames: {rec}; check annotation/guards')
    if not result: raise ValueError('No labeled frames retained')
    for split in (('train',) if pilot else SPLITS):
        group=[r for r in result if r['split']==split]
        if {r['reading_target'] for r in group if r['reading_target'] is not None}!={0,1}:
            msg=f'{split} lacks reading or visible non-reading examples'
            if not pilot: raise ValueError(msg)
            warnings.append(msg)
        if {r['presence_target'] for r in group if r['presence_target'] is not None}!={0,1}: warnings.append(f'{split} lacks present or away examples')
        if not any(r['activity']=='UNOBSERVABLE' for r in group): warnings.append(f'{split} has no UNOBSERVABLE examples')
    train=[r for r in result if r['split']=='train']
    missing=[dict(group=g,feature=k,missing=sum(r[k] is None for r in train),total=len(train),missing_pct=round(100*sum(r[k] is None for r in train)/len(train),2)) for g,keys in GROUPS.items() for k in keys]
    report=dict(pilot=pilot,feature_count=len(FEATURES),total_frames=len(result),participants=len(participants),recordings=len(records),dropped=dict(dropped),configuration=dict(zip(CONFIG,signature)),guard_start_s=guard_start,guard_end_s=guard_end,warnings=warnings,splits={s:{'participants':len({r['participant_id'] for r in result if r['split']==s}),'frames':sum(r['split']==s for r in result),'activities':dict(Counter(r['activity'] for r in result if r['split']==s)),'expected_states':dict(Counter(r['expected_state'] for r in result if r['split']==s))} for s in SPLITS})
    return result,missing,report


def write_csv(path, fields, rows):
    with Path(path).open('w',newline='',encoding='utf-8') as f:
        writer=csv.DictWriter(f,fieldnames=fields); writer.writeheader(); writer.writerows(rows)


def save(output_dir, rows, missing, report):
    out=Path(output_dir); out.mkdir(parents=True,exist_ok=False)
    write_csv(out/'frame_dataset.csv',META+FEATURES,rows)
    for split in SPLITS:
        group=[r for r in rows if r['split']==split]
        write_csv(out/f'{split}.csv',META+FEATURES,group)
        write_csv(out/f'reading_{split}.csv',META+FEATURES,[r for r in group if r['reading_target'] is not None])
    write_csv(out/'train_missingness.csv',['group','feature','missing','total','missing_pct'],missing)
    (out/'feature_schema.json').write_text(json.dumps(dict(groups=GROUPS,features=FEATURES,metadata=META,missing='blank CSV cell',reading_target='1=reading activity; 0=visible other activity; blank=not applicable',expected_state='policy evaluation target, not model prediction'),indent=2)+'\n')
    (out/'dataset_report.json').write_text(json.dumps(report,indent=2)+'\n')
