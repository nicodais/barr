"""Bake a tile of eroded bedrock for the distant escarpments.
Run from the root with numpy, scipy and Pillow. The resulting vector field
is shipped with the game. No simulation or CPU readback on the phone.
"""
from pathlib import Path
import numpy as np
from scipy.ndimage import gaussian_filter as blur, map_coordinates
from PIL import Image

H,W=192,1536
rng=np.random.default_rng(129831)
v,u=np.mgrid[:H,:W]

def noise(h,w):
    base=rng.normal(size=(H,W))
    f=blur(base,(h,w),mode=('reflect','wrap'))
    return f/f.std()

# Warped ridged noise. Spurs extend in the fall direction. More small
# fractures are exposed at the heads of gullies near the divide.
def ridge(h,w):
    field=noise(h,w)
    x=u+noise(h*1.25,w*1.15)*w*.35 + noise(h*.39,w*.4)*w*.093
    return 1-np.abs(map_coordinates(field,[v,x],mode='grid-wrap',order=1))

y=(H-1-v)/H
rock=18*ridge(58,31)+11*ridge(29,14)+4.9*ridge(14,6)+2.12*ridge(6,2.9)+.65*ridge(3,1.32)
rock*=.18+.82*y**.49
rock+=1.8*noise(11,29)+.22*noise(.96,1.6)
elevation=rock+y*H*1.06
# At each step, route water from the next contour through the three
# nearest downstream cells. Concentrated runoff deepens the narrow cuts.
for step in range(5):
    area=np.ones_like(rock)
    for j in range(H-1):
        d=elevation[j]-elevation[j+1]
        left=elevation[j]-np.roll(elevation[j+1],1)
        right=elevation[j]-np.roll(elevation[j+1],-1)
        paths=np.exp(np.clip(np.stack((left-.35,d,right-.35))*1.55,-13,13))
        flow=area[j]*paths/paths.sum(axis=0)
        area[j+1]+=.96*(flow[1]+np.roll(flow[0],-1)+np.roll(flow[2],1))
    erode=np.log1p(area)*np.clip(-np.gradient(elevation,axis=0),0,2.7)**.42
    elevation-=.23*blur(erode,(.72,.51),mode=('reflect','wrap'))
    elevation=.94*elevation+.06*blur(elevation,.81,mode=('reflect','wrap'))

h=elevation-y*H*1.06
dy,dx=np.gradient(h)
mid=h-blur(h,(6,5),mode=('reflect','wrap'))
valley=h-blur(h,(20,17),mode=('reflect','wrap'))
rake=.27*np.tanh(mid*.29)+.18*np.tanh(valley*.106)
# Slopes, then a cavity mask. No lighting is baked into the tangents.
rgb=np.stack((.5-.44*np.tanh(dx*.63),.5+.46*np.tanh(dy*.81),.5+rake),axis=2)
Image.fromarray(np.rint(rgb*255).astype(np.uint8)).save(Path('assets/field/ravines.webp'),lossless=True,method=6)
