"""Evaluate silhouettes in a game capture against its 3x linear-size reference.
Run edge-study.js twice (base and candidate) with the same car and --size.
Excludes the moving sky, vegetation at the screen edges and wind-driven effects.
"""
from pathlib import Path
import argparse
import numpy as np
from scipy.ndimage import sobel
from PIL import Image

def read(name):
    return np.asarray(Image.open(name).convert('L'), dtype='f')

def evaluate(base, candidate, name, guides=None):
    a=read(base/(name+'-0.jpg'))
    b=read(candidate/(name+'-0.jpg'))
    reference=read(base/(name+'-0-hi.jpg'))
    h,w=a.shape
    assert reference.shape==(h*3,w*3)
    ref=reference.reshape(h,3,w,3).mean(axis=(1,3))
    gy,gx=np.mgrid[:h,:w]
    area=(abs(gx-w*.5)<w*.31)&(gy>h*.163)&(gy<h*.868)
    grad=lambda f: np.hypot(sobel(f,0),sobel(f,1))/8
    target=grad(ref)
    region=area&(target>12)
    assert np.count_nonzero(region)>200
    diff=lambda f: float(np.mean(np.abs((f-ref)[region])))
    detail=lambda f:float(grad(f)[region].mean()/target[region].mean())
    # Remove true scene motion from each screen derivative. A sharper
    # rendering has larger pan differences, even if it tracks faithfully.
    if guides:
        truth=np.stack([read(guides/(name+f'-{i}-hi.jpg')).reshape(h,3,w,3).mean(axis=(1,3)) for i in range(5)])
        expected=np.diff(truth,axis=0)[:,region]
    else:expected=0.
    def changing(folder):
        stack=np.stack([read(folder/(name+f'-{i}.jpg')) for i in range(5)],axis=0)
        # Time derivative of the moving silhouette. The shutter is unchanged.
        return float(np.mean(np.abs(np.diff(stack,axis=0)[:,region]-expected)))
    print(name, 'edge pixels', np.count_nonzero(region),
          'mean error %.3f -> %.3f'%(diff(a),diff(b)),
          'contrast %.3f -> %.3f'%(detail(a),detail(b)),
          ('motion error %.3f -> %.3f' if guides else 'small pan %.3f -> %.3f')%(changing(base),changing(candidate)),flush=True)
    return diff(a),diff(b),changing(base),changing(candidate)

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('base',type=Path)
    parser.add_argument('candidate',type=Path)
    parser.add_argument('--guides',type=Path,help='Supersampled version of every pan position')
    args=parser.parse_args()
    results=[]
    for ref in sorted(args.base.glob('*-0-hi.jpg')):
        name=ref.stem.split('-')[0]
        if (args.candidate/(name+'-4.jpg')).is_file() and (not args.guides or (args.guides/(name+'-4-hi.jpg')).is_file()):
            results.append(evaluate(args.base,args.candidate,name,args.guides))
    if results:print('Mean across these views',np.mean(results,axis=0))
