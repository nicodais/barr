"""Measure luma of equally framed shots. Use sun-study.js on both backends."""
from pathlib import Path
import sys
import numpy as np
from PIL import Image

def read(path):
    with Image.open(path) as src:
        return np.asarray(src.convert('RGB'),dtype=np.float32)

def stats(a):
    h,w=a.shape[:2]
    lum=a @ np.asarray([.211,.715,.074],dtype=np.float32)
    return np.asarray([lum[:h//5].mean(),np.median(lum[h//3:3*h//4,w//3:2*w//3]),lum[h*3//4:,:w//3].mean(),lum[h*3//4:,w*2//3:].mean(), np.percentile(lum,1),np.percentile(lum,99)])
def pair(paths):
    dirs=list(map(Path,paths))
    report=[]
    print('Pose, Sky, Subject, Near left, Near right, First percentile, 99th percentile, Mean absolute difference')
    for f in sorted(dirs[0].glob('*.jpg')):
        p=dirs[1]/f.name
        if not p.exists():continue
        a,b=read(f), read(p)
        err=np.abs(a-b).mean()
        delta=stats(a)-stats(b)
        print(f'{f.stem:16s}',*np.round(delta,1),round(float(err),1))
        report.append([*delta,err])
    assert report
    print('Mean absolute',*np.round(np.abs(report).mean(axis=0),2))
if __name__=='__main__':
    pair(sys.argv[1:])
