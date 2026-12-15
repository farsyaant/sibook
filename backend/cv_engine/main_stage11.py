"""Replay saved Stage 10 OOF scores; never refits the model or uses future frames."""
import argparse, json
from pathlib import Path
from collections import defaultdict, Counter
from dataclasses import asdict
from src.features.feature_fusion import read_csv, write_csv, number, META
from src.features.temporal_analysis import TemporalAnalyzer, TemporalConfig, TEMPORAL_FIELDS, METHODS
from main_stage9 import metrics


def load_oof(path, model='random_forest'):
    rows=[r for r in read_csv(path,META+['model','fold','ml_reason','ml_score','ml_presence','ml_observable','ml_score_kind']) if r['model']==model]
    if not rows: raise ValueError('No matching OOF rows')
    seen=set(); rec_folds={}
    for r in rows:
        key=(r['participant_id'],r['recording_id'],r['frame_id']); fold=number(r['fold']); t=number(r['timestamp'])
        if key in seen or t is None or fold is None or fold<1 or r['split']!='train' or r['ml_score_kind']!='probability_estimate': raise ValueError('Invalid/duplicate OOF row or non-probability score')
        seen.add(key)
        if rec_folds.setdefault(key[:2],fold)!=fold: raise ValueError('Recording crosses OOF folds')
    return sorted(rows,key=lambda r:(r['participant_id'],r['recording_id'],float(r['timestamp'])))


def replay(rows, config):
    analyzer=TemporalAnalyzer(config); result=[]; last=None; last_t=None; prev=None; switches=0; seconds=0.; transitions=0
    for r in rows:
        # Never cross recording boundaries. Segment IDs/labels are not used to reset
        # (no ground-truth oracle); gaps from annotation filtering trigger reset.
        key=(r['participant_id'],r['recording_id']); t=float(r['timestamp'])
        if key!=last: analyzer.reset(); prev=None; last_t=None
        d={k:number(r[k]) for k in ('ml_score','ml_presence','ml_observable')}; d['ml_reason']=r['ml_reason']
        out=analyzer.update(t,d); state=out['temporal_state']
        if last_t is not None and 0<t-last_t<=config.max_gap_s+1e-9:
            seconds+=t-last_t; transitions+=1; switches+=int(state!=prev)
        result.append({**r,**out,'experiment':config.method,'threshold':config.threshold,'predicted_state':state,'rule_reason':out['temporal_reason']})
        last=key; last_t=t; prev=state
    report=metrics(result); report.update(config=asdict(config),state_switches=switches,valid_adjacent_pairs=transitions,observed_contiguous_s=seconds,switches_per_minute=60*switches/seconds if seconds else None)
    act=[]
    for a in sorted({r['activity'] for r in result}):
        subset=[r for r in result if r['activity']==a]; counts=Counter(r['predicted_state'] for r in subset)
        act.append(dict(experiment=config.method,threshold=config.threshold,activity=a,frames=len(subset),**{s:counts[s] for s in ('READING','ABSENT','UNCERTAIN')},correct=sum(r['expected_state']==r['predicted_state'] for r in subset)))
    return report,result,act


def run(path,out,model='random_forest'):
    rows=load_oof(path,model); out=Path(out); out.mkdir(parents=True,exist_ok=False)
    configs=[TemporalConfig(method='raw',threshold=t,exit_threshold=min(.55,t)) for t in (.5,.6,.7)]+[TemporalConfig(method=m) for m in ('vote','ema','hysteresis')]
    reports={}; comparison=[]; predictions=[]; acts=[]
    for c in configs:
        name=f'{c.method}_{c.threshold:.2f}'; report,pred,act=replay(rows,c); reports[name]=report; predictions.extend(pred); acts.extend(act)
        reading=report['per_state']['READING']; comparison.append(dict(experiment=name,accuracy=report['accuracy'],macro_f1=report['macro_f1'],reading_precision=reading['precision'],reading_recall=reading['recall'],reading_f1=reading['f1'],false_reading_rate=report['visible_nonreading_false_reading_rate'],absent_precision=report['per_state']['ABSENT']['precision'],switches=report['state_switches'],switches_per_minute=report['switches_per_minute']))
    write_csv(out/'temporal_comparison.csv',list(comparison[0]),comparison)
    write_csv(out/'temporal_predictions.csv',list(predictions[0]),predictions)
    write_csv(out/'activity_results.csv',list(acts[0]),acts)
    report=dict(model=model,frames=len(rows),recordings=len({r['recording_id'] for r in rows}),evaluation_note='Development replay of recording-held-out OOF scores; no independent test; annotation gaps reset history; no transition ground truth',experiments=reports)
    (out/'temporal_report.json').write_text(json.dumps(report,indent=2)+'\n')
    print('SIBOOK CV - Stage 11: TEMPORAL SUMMARY'); print(json.dumps(comparison,indent=2)); print('Output:',out)
    return report

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__); p.add_argument('--oof',default='outputs/stage10_pilot_v1/oof_predictions.csv'); p.add_argument('--output-dir',default='outputs/stage11_pilot_v1'); p.add_argument('--model',default='random_forest',choices=['logistic','random_forest','xgboost']); a=p.parse_args()
    try: run(a.oof,a.output_dir,a.model)
    except (ValueError,OSError,KeyError) as e: p.exit(2,f'Stage 11 error: {e}\n')
