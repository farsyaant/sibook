"""Offline Stage 9 evaluation. No model training, no external libraries."""
import argparse
import json
import time
from pathlib import Path
from collections import Counter
from src.features.feature_fusion import FEATURES, META, read_csv, write_csv, number
from src.features.rule_classifier import RuleConfig, STATES, classify
from dataclasses import asdict


def quantile(xs,q):
    if not xs: return None
    a=(len(xs)-1)*q; lo=int(a); hi=min(lo+1,len(xs)-1)
    return xs[lo]+(xs[hi]-xs[lo])*(a-lo)


def eda(rows):
    out=[]
    for activity in sorted({r['activity'] for r in rows}):
        group=[r for r in rows if r['activity']==activity]
        for f in FEATURES:
            vals=sorted(v for r in group if (v:=number(r[f])) is not None)
            out.append(dict(activity=activity,feature=f,n=len(group),valid=len(vals),coverage_pct=100*len(vals)/len(group),p10=quantile(vals,.1),median=quantile(vals,.5),p90=quantile(vals,.9),mean=sum(vals)/len(vals) if vals else None))
    return out


def metrics(rows):
    cm={a:{b:0 for b in STATES} for a in STATES}
    for r in rows: cm[r['expected_state']][r['predicted_state']]+=1
    per={}
    for s in STATES:
        tp=cm[s][s]; support=sum(cm[s].values()); predicted=sum(cm[t][s] for t in STATES)
        precision=tp/predicted if predicted else 0.0
        recall=tp/support if support else None
        f1=2*tp/(support+predicted) if support+predicted else 0.0
        per[s]=dict(support=support,predicted=predicted,precision=precision,recall=recall,f1=f1)
    n=len(rows)
    reading=[r for r in rows if number(r['reading_target'])==1]
    nonreading=[r for r in rows if number(r['reading_target'])==0]
    return dict(frames=n,accuracy=sum(cm[s][s] for s in STATES)/n if n else None,
                macro_f1=sum(x['f1'] for x in per.values())/len(STATES) if n else None,
                per_state=per,confusion_matrix=cm,
                reading_recall=sum(r['predicted_state']=='READING' for r in reading)/len(reading) if reading else None,
                visible_nonreading_false_reading_rate=sum(r['predicted_state']=='READING' for r in nonreading)/len(nonreading) if nonreading else None,
                predicted_states=dict(Counter(r['predicted_state'] for r in rows)),
                reasons=dict(Counter(r['rule_reason'] for r in rows)))


def main():
    p=argparse.ArgumentParser(description='SIBOOK Stage 9 offline rule baseline')
    p.add_argument('--dataset',default='data/processed/pilot_v1/frame_dataset.csv')
    p.add_argument('--split',choices=['train','validation','test'],default='train')
    p.add_argument('--rules',default='config/stage9_rules.json')
    p.add_argument('--output-dir',default='outputs/stage9_pilot_v1')
    a=p.parse_args()
    try:
        cfg=RuleConfig.load(a.rules)
        rows=[r for r in read_csv(a.dataset,META+FEATURES) if r['split']==a.split]
        if not rows: raise ValueError(f'No data for split {a.split}')
        if any(r['expected_state'] not in STATES for r in rows): raise ValueError('Unexpected expected_state')
        pred=[]; timings=[]
        for r in rows:
            start=time.perf_counter(); decision=classify(r,cfg); timings.append((time.perf_counter()-start)*1000)
            pred.append({**{k:r[k] for k in META},**decision})
        report=metrics(pred)
        report.update(split=a.split,participants=len({r['participant_id'] for r in rows}),recordings=len({r['recording_id'] for r in rows}),evaluation_note='In-sample development only; not generalization' if a.split=='train' else 'Held-out split; verify participant independence and freeze rules before evaluation',rules=asdict(cfg),mean_rule_ms=sum(timings)/len(timings))
        activity=[]
        for label in sorted({r['activity'] for r in pred}):
            g=[r for r in pred if r['activity']==label]; counts=Counter(r['predicted_state'] for r in g)
            activity.append(dict(activity=label,frames=len(g),**{s:counts[s] for s in STATES},correct=sum(r['predicted_state']==r['expected_state'] for r in g)))
        out=Path(a.output_dir); out.mkdir(parents=True,exist_ok=False)
        write_csv(out/'predictions.csv',list(pred[0]),pred)
        write_csv(out/'activity_results.csv',list(activity[0]),activity)
        if a.split=='train':
            stats=eda(rows); write_csv(out/'activity_feature_stats.csv',list(stats[0]),stats)
        (out/'rule_report.json').write_text(json.dumps(report,indent=2)+'\n')
        print('SIBOOK CV - Stage 9: RULE-BASED SUMMARY'); print(json.dumps(report,indent=2)); print('Output:',out)
    except (ValueError,OSError,TypeError,KeyError) as e: p.exit(2,f'Stage 9 error: {e}\n')

if __name__=='__main__': main()
