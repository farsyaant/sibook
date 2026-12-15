import argparse
import json
from src.features.feature_fusion import build, save


def main():
    p=argparse.ArgumentParser(description='SIBOOK Stage 8: build labeled frame dataset from Stage 7 CSV logs')
    p.add_argument('--manifest',required=True)
    p.add_argument('--root',default='.',help='Base directory for csv_path entries in manifest')
    p.add_argument('--output-dir',default='data/processed/stage8')
    p.add_argument('--pilot',action='store_true',help='Train-only debugging; not an evaluation split')
    p.add_argument('--guard-start',type=float,default=.75)
    p.add_argument('--guard-end',type=float,default=.25)
    a=p.parse_args()
    try:
        rows,missing,report=build(a.manifest,a.root,a.pilot,a.guard_start,a.guard_end)
        save(a.output_dir,rows,missing,report)
    except (ValueError,OSError) as e: p.exit(2,f'Stage 8 error: {e}\n')
    print('SIBOOK CV - Stage 8: DATASET SUMMARY')
    print(json.dumps(report,indent=2))
    print(f'Output: {a.output_dir}')


if __name__=='__main__': main()
