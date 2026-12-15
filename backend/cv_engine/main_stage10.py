"""Grouped development CV and final prototype training, or held-out evaluation."""
import argparse
import json
import time
from pathlib import Path
from collections import Counter
from dataclasses import asdict
import numpy as np
import joblib
from sklearn.model_selection import StratifiedGroupKFold
from sklearn.metrics import accuracy_score, f1_score, precision_score, recall_score, balanced_accuracy_score
from src.features.feature_fusion import FEATURES, META, read_csv, write_csv, number, labels
from src.features.ml_classifier import NAMES, V3, matrix, make_model, scores, default_threshold, gate, combine, make_bundle, load_bundle, validate_threshold
from src.features.rule_classifier import RuleConfig, STATES
from main_stage9 import metrics


def load_rows(path):
    rows=read_csv(path,META+FEATURES)
    seen=set(); participant_splits={}; rec_splits={}
    for r in rows:
        if r['split'] not in ('train','validation','test') or not r['participant_id'] or not r['recording_id']:
            raise ValueError('Invalid split or IDs')
        p,rec=r['participant_id'],r['recording_id']; key=(p,rec,r['frame_id'])
        if key in seen: raise ValueError(f'Duplicate frame: {key}')
        seen.add(key)
        if participant_splits.setdefault(p,r['split'])!=r['split'] or rec_splits.setdefault(rec,(p,r['split']))!=(p,r['split']):
            raise ValueError('Participant/recording crosses dataset splits')
        if (number(r['presence_target']),number(r['reading_target']),r['expected_state'])!=labels(r['activity']):
            raise ValueError('Activity and targets inconsistent')
    return rows


def grouped_folds(rows, n_splits=3, seed=42, group_mode='auto'):
    p={r['participant_id'] for r in rows}
    mode=('recording' if len(p)==1 else 'participant') if group_mode=='auto' else group_mode
    if mode=='recording' and len(p)>1: raise ValueError('Multi-participant data must use participant grouping')
    groups=np.array([r['recording_id'] if mode=='recording' else r['participant_id'] for r in rows])
    y=np.array([r['expected_state'] for r in rows]); binary=np.array([-1 if number(r['reading_target']) is None else int(number(r['reading_target'])) for r in rows])
    if len(set(groups))<n_splits or n_splits<2: raise ValueError('Not enough groups for requested folds')
    # Choose a feasible split using labels/groups ONLY, never model scores/features.
    # StratifiedGroupKFold can miss a feasible assignment for small heterogeneous groups.
    for s in range(seed,seed+30):
        folds=list(StratifiedGroupKFold(n_splits=n_splits,shuffle=True,random_state=s).split(np.zeros(len(rows)),y,groups))
        if all(set(binary[tr])>={0,1} and set(binary[va])>={0,1} and not set(groups[tr])&set(groups[va]) for tr,va in folds):
            return folds,groups,binary,mode,s
    unique=np.unique(groups)
    counts=np.array([[np.sum((groups==g)&(binary==c)) for c in (0,1,-1)] for g in unique])
    target=counts.sum(axis=0)/n_splits
    rng=np.random.default_rng(seed); best=None; best_loss=float('inf')
    for _ in range(2000):
        parts=np.array_split(rng.permutation(len(unique)),n_splits)
        totals=np.array([counts[part].sum(axis=0) for part in parts])
        if np.any(totals[:,:2]==0): continue
        loss=float(np.sum(((totals-target)/np.maximum(target,1))**2))
        if loss<best_loss: best_loss=loss; best=parts
    if best is not None:
        folds=[]
        for part in best:
            mask=np.isin(groups,unique[part]); folds.append((np.flatnonzero(~mask),np.flatnonzero(mask)))
        return folds,groups,binary,mode,seed
    raise ValueError('No feasible group split with both reading classes in every fold; collect more groups or use --folds 2')


def binary_metrics(y,p):
    if not len(y): return None
    return dict(frames=len(y),accuracy=float(accuracy_score(y,p)),balanced_accuracy=float(balanced_accuracy_score(y,p)),precision=float(precision_score(y,p,zero_division=0)),recall=float(recall_score(y,p,zero_division=0)),f1=float(f1_score(y,p,zero_division=0)))


def evaluate(rows, gates, raw_scores=None, name='RB-V3', threshold=None, fold_ids=None):
    preds=[]; binary_y=[]; binary_p=[]
    for i,(r,g) in enumerate(zip(rows,gates)):
        if raw_scores is None:
            dec=dict(predicted_state=g['predicted_state'],ml_reason=g['rule_reason'],ml_presence=g['rule_presence'],ml_observable=g['rule_observable'],ml_score=g['reading_score'],ml_score_kind='rule_evidence',ml_threshold=3.)
        else:
            dec=combine(g,float(raw_scores[i]),name,threshold)
            target=number(r['reading_target'])
            if target is not None:
                binary_y.append(int(target)); binary_p.append(int(raw_scores[i]>=threshold))
        preds.append({**{k:r[k] for k in META},'model':name,'fold':None if fold_ids is None else int(fold_ids[i]),'raw_model_score':None if raw_scores is None else float(raw_scores[i]),**dec})
    report=metrics([{**r,'rule_reason':r['ml_reason']} for r in preds]); report['binary_before_gate']=binary_metrics(binary_y,binary_p) if raw_scores is not None else None
    # Per-recording metrics show influence of unequal recording length.
    report['mean_recording_accuracy']=float(np.mean([np.mean([r['expected_state']==r['predicted_state'] for r in preds if r['recording_id']==rec]) for rec in sorted({r['recording_id'] for r in preds})]))
    return report,preds


def activities(preds):
    result=[]
    for a in sorted({r['activity'] for r in preds}):
        rows=[r for r in preds if r['activity']==a]; counts=Counter(r['predicted_state'] for r in rows)
        result.append(dict(model=rows[0]['model'],activity=a,frames=len(rows),**{s:counts[s] for s in STATES},correct=sum(r['predicted_state']==r['expected_state'] for r in rows)))
    return result


def run_training(rows, out, rules=V3, n_splits=3, seed=42, jobs=2, names=NAMES, selected=None, config=None):
    folds,groups,y,mode,split_seed=grouped_folds(rows,n_splits,seed)
    X=matrix(rows); gates=[gate(r,rules) for r in rows]; fold_ids=np.full(len(rows),-1,dtype=int); assignments=[]
    for i,(tr,va) in enumerate(folds,1):
        fold_ids[va]=i
        assignments.append(dict(fold=i,train_groups=sorted(set(groups[tr])),validation_groups=sorted(set(groups[va])),train_binary=int(np.sum(y[tr]>=0)),validation_binary=int(np.sum(y[va]>=0)),validation_states=dict(Counter(rows[j]['expected_state'] for j in va))))
    assert np.all(fold_ids>0)
    out=Path(out); out.mkdir(parents=True,exist_ok=False)
    baseline,bpred=evaluate(rows,gates,fold_ids=fold_ids); results={'RB-V3':baseline}; allpred=list(bpred); act=activities(bpred); fold_metrics=[]
    for name in names:
        print(f'Training {name} ({n_splits} grouped folds)',flush=True)
        oof=np.full(len(rows),np.nan); fit_times=[]; pred_times=[]
        for i,(tr,va) in enumerate(folds,1):
            eligible=tr[y[tr]>=0]; model=make_model(name,y[eligible],seed,jobs)
            t=time.perf_counter(); model.fit(X[eligible],y[eligible]); fit_times.append(time.perf_counter()-t)
            t=time.perf_counter(); oof[va]=scores(model,name,X[va]); pred_times.append((time.perf_counter()-t)*1000/len(va))
            eligible_val=va[y[va]>=0]; bm=binary_metrics(y[eligible_val],(oof[eligible_val]>=default_threshold(name)).astype(int))
            fold_metrics.append(dict(model=name,fold=i,**bm,fit_s=fit_times[-1],batch_score_ms_per_frame=pred_times[-1]))
        if not np.isfinite(oof).all(): raise ValueError(f'Invalid OOF scores: {name}')
        report,pred=evaluate(rows,gates,oof,name,default_threshold(name),fold_ids)
        report.update(threshold=default_threshold(name),mean_fit_s=float(np.mean(fit_times)),mean_batch_score_ms_per_frame=float(np.mean(pred_times)))
        results[name]=report; allpred.extend(pred); act.extend(activities(pred))
    chosen=selected or max(names,key=lambda name:(results[name]['macro_f1'],-results[name]['visible_nonreading_false_reading_rate']))
    if chosen not in names: raise ValueError('Selected model was not evaluated')
    elig=y>=0; model=make_model(chosen,y[elig],seed,jobs); model.fit(X[elig],y[elig])
    bundle=make_bundle(chosen,model,rules,{r['participant_id'] for r in rows},config)
    joblib.dump(bundle,out/'selected_model.joblib',compress=3)
    comparison=[]
    for name,r in results.items():
        reading=r['per_state']['READING']
        comparison.append(dict(model=name,accuracy=r['accuracy'],macro_f1=r['macro_f1'],reading_precision=reading['precision'],reading_recall=reading['recall'],reading_f1=reading['f1'],false_reading_rate=r['visible_nonreading_false_reading_rate'],absent_precision=r['per_state']['ABSENT']['precision'],mean_recording_accuracy=r['mean_recording_accuracy'],binary_f1=(r['binary_before_gate'] or {}).get('f1')))
    write_csv(out/'model_comparison.csv',list(comparison[0]),comparison)
    write_csv(out/'oof_predictions.csv',list(allpred[0]),allpred)
    write_csv(out/'activity_results.csv',list(act[0]),act)
    write_csv(out/'fold_metrics.csv',list(fold_metrics[0]),fold_metrics)
    report=dict(frames=len(rows),binary_training_frames=int(np.sum(elig)),feature_count=len(FEATURES),participants=len(bundle['training_participants']),recordings=len({r['recording_id'] for r in rows}),group_mode=mode,fold_count=n_splits,seed=seed,split_seed=split_seed,folds=assignments,selected_model=chosen,selection='manual override' if selected else 'highest pooled OOF three-state macro F1, tie: lower false reading rate',evaluation_note='Recording-held-out development CV within one participant; selection and prior RB-V3 tuning use this pilot, not independent test' if mode=='recording' else 'Participant-grouped development CV on train; selection not independent test',configuration=config,rules=asdict(rules),versions=bundle['versions'],models=results)
    (out/'ml_report.json').write_text(json.dumps(report,indent=2)+'\n')
    print('SIBOOK CV - Stage 10: ML SUMMARY'); print(json.dumps(dict(selected_model=chosen,group_mode=mode,comparison=comparison),indent=2)); print('Output:',out)
    return report


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--dataset',default='data/processed/pilot_v1/frame_dataset.csv'); p.add_argument('--output-dir',default='outputs/stage10_pilot_v1'); p.add_argument('--rules',default='config/stage9_rules_v3.json'); p.add_argument('--folds',type=int,default=3); p.add_argument('--seed',type=int,default=42); p.add_argument('--jobs',type=int,default=2); p.add_argument('--models',nargs='+',choices=NAMES,default=list(NAMES)); p.add_argument('--select-model',choices=NAMES); p.add_argument('--bundle'); p.add_argument('--split',choices=['train','validation','test'],default='train')
    a=p.parse_args()
    try:
        if a.jobs<1: raise ValueError('jobs must be positive')
        rows=[r for r in load_rows(a.dataset) if r['split']==a.split]
        if not rows: raise ValueError(f'Empty split: {a.split}')
        report_path=Path(a.dataset).parent/'dataset_report.json'; config=json.loads(report_path.read_text()).get('configuration') if report_path.exists() else None
        if a.bundle:
            if a.split=='train': raise ValueError('Bundle evaluation expects validation or test')
            b=load_bundle(a.bundle)
            if set(b['training_participants']) & {r['participant_id'] for r in rows}: raise ValueError('Held-out evaluation includes training participants')
            if b['configuration'] is not None and config!=b['configuration']: raise ValueError('Extraction configuration mismatch')
            gates=[gate(r,RuleConfig(**b['rules'])) for r in rows]
            result,preds=evaluate(rows,gates,scores(b['model'],b['name'],matrix(rows)),b['name'],b['threshold']); baseline,bpred=evaluate(rows,gates)
            out=Path(a.output_dir); out.mkdir(parents=True,exist_ok=False)
            write_csv(out/'predictions.csv',list(preds[0]),preds+bpred); act=activities(preds)+activities(bpred); write_csv(out/'activity_results.csv',list(act[0]),act)
            (out/'heldout_report.json').write_text(json.dumps(dict(split=a.split,model=b['name'],results=result,baseline=baseline),indent=2)+'\n'); print(json.dumps(result,indent=2)); return
        if a.split!='train': raise ValueError('Training must use train only')
        rules=RuleConfig.load(a.rules)
        if rules!=V3: raise ValueError('Stage 10 comparison expects fixed RB-V3 rules')
        run_training(rows,a.output_dir,rules,a.folds,a.seed,a.jobs,tuple(dict.fromkeys(a.models)),a.select_model,config)
    except (ValueError,OSError,KeyError,TypeError) as e: p.exit(2,f'Stage 10 error: {e}\n')

if __name__=='__main__': main()
