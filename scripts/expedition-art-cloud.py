"""Bake a tileable scattering texture for the approaching dust front.
From the game root run python3 scripts/expedition-art-cloud.py. Each texel
integrates the radiance and optical depth of 40 slices through turbulent
sand, so a phone only needs two curved shells at runtime."""
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates
from scipy.fft import rfft2, irfft2, fftfreq, rfftfreq

W,H,D = 896,288,40
rng = np.random.default_rng(31051991)
y,x = np.mgrid[:H,:W].astype('f')
y /= H
x /= W
def gust(l):
    h = rng.standard_normal((H,W),dtype='f')
    f = rfft2(h)
    q2 = rfftfreq(W,1).astype('f')**2 + fftfreq(H,1).astype('f')[:,None]**2
    f *= np.exp(-q2*l*l)
    a = irfft2(f)
    return (a-a.mean())/a.std()
def saturate(q): return q.clip(0,1)
def density(x,y,z):
    out = np.zeros_like(x)
    for j,a in enumerate((.102,.082,.064,.044,.026,.017,.009,.004)):
        m = 2**j
        grid=rng.standard_normal((min(m*2+3,60),3*m,9*m),dtype='f')
        for i in range(D):
            coords=np.array([np.full_like(y,z[i]*min(m,32)),y*(3*m),x[i]*(9*m)])
            out[i] += a*map_coordinates(grid,coords,order=1,mode='grid-wrap')
    return out
z=np.linspace(0,1,D,dtype='f')
# Shear the crest into breaking curls. Keep all channels periodic along x.
wave=gust(50)*.047+gust(14)*.016+gust(4)*.004
body=gust(91)*.031+gust(12)*.011
u = x[None,:,:]+(.25*z[:,None,None]+.75)*wave/3
v = y+body+.38*wave
field = density(u,v,z)
head = z[:,None,None]-.46+.84*(y-.44)**2
crest = y-.737+.77*head**2
sigma=saturate((field-crest)*6.2)*saturate((field+.34-np.abs(head))*5.7)
sigma*=.11+.9*saturate((1.0-y)**2+.29*field)
# Integrate incoming light at an angle, keeping an airy translucent rim.
depth=np.zeros_like(sigma)
for r in range(H-2,-1,-1):
    prev=depth[:,r+1]+sigma[:,r+1]
    shadow=np.roll(prev,1,axis=1)
    depth[:,r]=shadow*.8
    depth[1:,r]+=shadow[:-1]*.2
ambient=np.exp(-np.cumsum(sigma[:,::-1],axis=1)*.043)[:,::-1]
direct=np.exp(-depth*.18)
light=np.stack([
    .065+.398*ambient+.63*direct,
    .027+.201*ambient+.442*direct,
    .015+.119*ambient+.323*direct],axis=-1)
emitted=np.zeros((H,W,3),dtype='f')
trans=np.ones((H,W),dtype='f')
for i in range(D):
    a=1-np.exp(-sigma[i]*1.24)
    emitted+=light[i]*(trans*a)[:,:,None]
    trans*=1-a
alpha=1-trans
rgb=emitted/np.maximum(alpha[:,:,None],.0001)
rgb*=1+.036*gust(7)[:,:,None]+.014*gust(3)[:,:,None]
rgba=np.dstack([np.power(saturate(rgb),1/2.2),alpha*saturate((1-y)*12)])
out=Path(__file__).parents[1]/'assets/field/expedition-art-front.webp'
Image.fromarray(np.rint(rgba[::-1]*255).astype('uint8')).save(out,quality=89,method=5)
print(out.stat().st_size, 'bytes. Opacity by height', alpha[::36].mean(axis=1))
