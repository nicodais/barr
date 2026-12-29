"""Bake a stylized celestial hemisphere in a stereographic projection.
The spiral arm and stars are procedural, not a navigational star chart.
Red in the lower left corner carries a lunar albedo map.
"""
from pathlib import Path
import numpy as np
from scipy.ndimage import zoom
from PIL import Image
rng = np.random.default_rng(20260928)
n=896
v,u=np.mgrid[:n,:n].astype('f')
u=(u+.5)*2/n-1
v=(v+.5)*2/n-1
d=u*u+v*v
x,y,z=2*u/(d+1),(1-d)/(1+d),2*v/(d+1)
def noise(w):
    a=zoom(rng.normal(size=(w,w)).astype('f'),n/w,order=2)
    return a[:n,:n]
def ridge(g):
    return np.exp(-g*g)
def norm(a):
    return np.clip(a,0,1)
# The great circle leans over the eastern ridge. The dense core and the
# secondary cluster have independent banks of dark foreground dust.
gal=.72*x-.42*y+.552*z
forward=-.22*x+.60*y+.77*z
mass=.29+.46*norm(.5+.5*forward)+.58*norm(forward)**6
texture=sum((noise(9*(2**k))*.76**k for k in range(7)))*.48
cloud=sum((noise(12*(2**k))*.81**k for k in range(6)))*.44
wide=ridge((gal+texture*.077)/.265)
spine=gal-.066*cloud+.017*np.sin(23*forward+texture)
light=ridge(spine/.102)
filament=ridge((spine+.046+cloud*.058)/.048)
dust=.74*ridge((gal+.046*cloud+.022*texture-.043)/.042)
dust+=.4*ridge((gal-.026*cloud+.018*texture+.135)/.032)
fine=norm(.41+texture*.22+.17*cloud+.115*noise(512))
body=mass*(wide*.52+light*.69+.19*filament)*(1-norm(dust))*(.46+.85*fine)
warm=norm(mass+cloud*.2-.36)
radiance=body[...,None]*np.array([.025,.031,.053],dtype='f')
radiance+=((body*warm)**1.3)[...,None]*np.array([.051,.024,.005],dtype='f')
# Oversampled star cores with a faint halo. Populate the sphere uniformly
# in azimuth and sine of altitude, plus weaker stars along the same arm.
def star(i,j,energy):
    colour=rng.choice([[1.,.78,.56],[.6,.77,1.],[.83,.92,1.],[.69,.86,1.],[.99,.95,.85]])
    a,b=round(i),round(j)
    if min(a,b,n-1-a,n-1-b)<5:return
    px=(axis[None,:]+a-i)**2+(axis[:,None]+b-j)**2
    kernel=np.exp(-px/(.48+.41*energy))
    kernel+=np.exp(-px/3.26)*.125*energy+np.exp(-px/13.)*.038*energy
    radiance[b-4:b+5,a-4:a+5]+=kernel[...,None]*energy*colour
axis=np.arange(-4,5)
for i in range(3550):
    angle=rng.random()*6.2831853
    r=rng.random()
    factor=.5*n*np.sqrt(1-r*r)/(1+r)
    energy=min(.049,.0017/(.012+rng.random())**1.07)
    star(n*.5+np.sin(angle)*factor,n*.5+np.cos(angle)*factor,energy)
for x0,y0 in rng.uniform(0,n-1,(39000,2)):
    if rng.random()<body[int(y0),int(x0)]*.39:
        star(x0,y0,.003+rng.random()**5*.042)
radiance*=norm((1.-d)*23.)[...,None]
out=np.sqrt(norm(radiance))
# A small cratered disk. The shader supplies phase scattering and the halo.
w=n//8
a=out[:w,:w]
t,s=np.mgrid[:w,:w]/w*2-1
m=np.full_like(s,.62)
for _ in range(15):
    r,c=rng.uniform(-.85,.85,2)
    m-=rng.uniform(.055,.23)*np.exp(-((s-c)**2+(t-r)**2)/rng.uniform(.013,.071))
for _ in range(172):
    r,c=rng.uniform(-1,1,2)
    dist=np.hypot(s-c,t-r)/rng.uniform(.005,.092)
    m+=.126*ridge((dist-1)*5)-.124*ridge(dist*1.5)
a[:]=norm(m+noise(222)[:w,:w]*.052+rng.uniform(-.08,.08,m.shape))[...,None]
dst=Path(__file__).parents[1]/'assets/field/galaxy.webp'
Image.fromarray(np.rint(255*out[::-1]).astype('uint8')).save(dst,quality=91,method=5)
print(dst.stat().st_size)
