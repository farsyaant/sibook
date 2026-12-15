"""Replay Stage 11 hysteresis results as separate estimated sessions."""
import argparse,csv,json
from pathlib import Path
from collections import defaultdict
from src.features.session_verification import SessionTracker, SESSION_FIELDS

REQUIRED={'participant_id','recording_id','frame_id','timestamp','experiment','threshold','expected_state','raw_state','temporal_state','ml_reason','ml_presence','ml_observable'}

def run(source,output,method='hysteresis',threshold=.6,max_gap=.35):
    groups=defaultdict(list); seen=set()
    with Path(source).open(newline='') as f:
        reader=csv.DictReader(f)
        if not REQUIRED.issubset(reader.fieldnames or []): raise ValueError('Missing required Stage 11 prediction columns')
        for r in reader:
            if r['experiment']!=method or abs(float(r['threshold'])-threshold)>1e-8: continue
            key=(r['participant_id'],r['recording_id']); ident=(*key,r['frame_id'])
            if ident in seen: raise ValueError('Duplicate frame in selected experiment')
            seen.add(ident); groups[key].append(r)
    if not groups: raise ValueError('No matching experiment')
    results=[]; audit=[]
    for key,rows in sorted(groups.items()):
        rows.sort(key=lambda r:float(r['timestamp']))
        tracker=SessionTracker(max_gap); ref=0.; ref_nonreading=0.; fp=0.; prev=None
        for r in rows:
            t=float(r['timestamp']); result=tracker.update(t,r); dt=result['session_interval_s']; kind=result['session_interval_type']
            # Reference duration only where both labels agree and sampled interval is continuous.
            if prev is not None and kind!='gap' and prev['expected_state']==r['expected_state']:
                if r['expected_state']=='READING': ref+=dt
                else:
                    ref_nonreading+=dt
                    if kind=='reading': fp+=dt
            prev=r
            audit.append(dict(participant_id=key[0],recording_id=key[1],frame_id=r['frame_id'],timestamp=t,expected_state=r['expected_state'],raw_state=r['raw_state'],temporal_state=r['temporal_state'],**result))
        s=tracker.finish('REPLAY_END'); results.append(dict(participant_id=key[0],recording_id=key[1],frames=s['frames'],elapsed_s=s['elapsed_s'],**{k+'_s':v for k,v in s['durations_s'].items()},reference_reading_s=ref,reference_nonreading_s=ref_nonreading,false_reading_s=fp,reading_error_s=s['durations_s']['reading']-ref))
    out=Path(output); out.mkdir(parents=True,exist_ok=False)
    for name,data in [('session_results.csv',results),('session_intervals.csv',audit)]:
        with (out/name).open('w',newline='') as f:
            w=csv.DictWriter(f,fieldnames=list(data[0])); w.writeheader(); w.writerows(data)
    sums={k:sum(r[k] for r in results) for k in ('elapsed_s','reading_s','uncertain_s','absent_s','paused_s','gap_s','reference_reading_s','reference_nonreading_s','false_reading_s','reading_error_s')}
    report=dict(method=method,threshold=threshold,recordings=len(results),participants=len({k[0] for k in groups}),frames=len(audit),totals=sums,mean_absolute_recording_reading_error_s=sum(abs(r['reading_error_s']) for r in results)/len(results),false_reading_duration_fraction=sums['false_reading_s']/sums['reference_nonreading_s'] if sums['reference_nonreading_s'] else None,evaluation_note='Pilot OOF replay; reference approximated from adjacent matching expected-state labels; no independent test or actual continuous transition annotations; no extrapolation. Gaps excluded from reference.')
    (out/'session_report.json').write_text(json.dumps(report,indent=2)+'\n'); print('SIBOOK CV - Stage 12: SESSION REPLAY SUMMARY'); print(json.dumps(report,indent=2)); print('Output:',out); return report

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__); p.add_argument('--predictions',default='outputs/stage11_pilot_v1/temporal_predictions.csv'); p.add_argument('--output-dir',default='outputs/stage12_pilot_v1'); p.add_argument('--method',choices=['raw','vote','ema','hysteresis'],default='hysteresis'); p.add_argument('--threshold',type=float,default=.6); p.add_argument('--max-gap',type=float,default=.35); a=p.parse_args()
    try: run(a.predictions,a.output_dir,a.method,a.threshold,a.max_gap)
    except (ValueError,OSError,KeyError) as e: p.exit(2,f'Stage 12 error: {e}\n')
