"""Reproduce the sand ripple data (NumPy, SciPy and FFmpeg).
Run in the project root. Generate a periodic elevation model, not a photo.
Red and green measure the two signed derivatives. Blue encodes elevation.
"""
from pathlib import Path
import subprocess
import numpy as np
from scipy.fft import rfft2, irfft2, rfftfreq, fftfreq
from scipy.ndimage import gaussian_filter, map_coordinates

N = 768
SIDE = 16.0
PITCH = .248
dx = SIDE / N
rng = np.random.default_rng(231117)
def noise():
    return rng.standard_normal((N,N),dtype=np.float32)
def gust(scale):
    a=gaussian_filter(noise(),scale/dx,mode='wrap')
    return (a-a.mean())/a.std()
def slope(a,axis):
    return (np.roll(a,-1,axis)-np.roll(a,1,axis))/(2*dx)

# Anisotropic Swift-Hohenberg pattern field. Wind selects the dominant
# direction but the fronts can bend, fork and end in dislocations. Solve
# the stiff fourth-order term implicitly on a periodic spectral grid.
x=(rfftfreq(N,dx)*PITCH).astype(np.float32)
z=(fftfreq(N,dx)*PITCH).astype(np.float32)[:,None]
dt=.38
penalty=(1-x*x-z*z)**2+2.25*z*z
implicit=1/(1+dt*penalty)
phi=noise()*.46
exposure=np.clip(.47+.071*gust(1.0)+.025*gust(.35),.24,.68)
for step in range(52):
    spectrum=rfft2(phi+dt*phi*(exposure-phi*phi))
    phi=irfft2(spectrum*implicit)

# A spatially varying wind field shifts the deposition line, with a small
# difference between the windward face and the steeper avalanche face.
j,i=np.indices((N,N),dtype=np.float32)
u=i+(.167*gust(1.16)+.032*gust(.38)+.0035*gust(.098))/dx
v=j+(.144*gust(.94)+.027*gust(.28))/dx
crest=map_coordinates(phi,[v,u],mode='grid-wrap',order=3)
aspect=slope(crest,1)*PITCH/(2*np.pi)
intensity=np.clip(.79+.21*gust(.92)+.096*gust(.29),.18,1.09)
h=(crest+.25*(crest**2-.24)+.41*crest*aspect)*.0088*intensity
h+=.00033*gust(.042)
h-=h.mean()
du=slope(h,1)
dv=slope(h,0)
# The WebGL and WebGPU loaders both flip the texture along V.
values=np.stack([du/.93,dv/.54,h/.028],axis=-1)
limits=np.mean(np.abs(values)>.5,axis=(0,1))
assert max(limits)<.002
out=Path('assets/field/bedforms.webp')
encoded=np.clip(np.rint(127*2*values+128),0,255).astype(np.uint8)
subprocess.run(['ffmpeg','-nostdin','-y','-loglevel','error','-f','rawvideo','-vcodec','rawvideo',
    '-pix_fmt','rgb24','-s',f'{N}x{N}','-i','pipe:0','-vframes','1','-c:v','libwebp',
    '-lossless','1','-compression_level','6',str(out)],input=encoded[::-1].tobytes(),check=True)
print(out,out.stat().st_size,'bytes')
print('Elevation (mm)',np.percentile(h*1000,[1,10,50,90,99]))
print('Wind-facing slope',np.percentile(du,[1,10,50,90,99]))
print('Clipped samples',limits)
