"""Simulate single-pixel edge coverage in an HDR off-road render.
Input colours span rubber, dusty enamel, chrome and sky in linear light.
Optimization uses only synthetic edges, not game screenshots.
"""
import numpy as np
from scipy.optimize import minimize
import time
def sat(v):return np.clip(v,0,1)
def smooth(a,b,t):
 t=sat((t-a)/(b-a))
 return t*t*(3-2*t)
def tone(x):
 # rational display response for the synthetic calibration
 v=x*.65
 return np.sqrt(sat((v*(2.51*v+.03))/(v*(2.43*v+.59)+.14)))
def build(n,seed):
 rng=np.random.default_rng(seed)
 rand=lambda:rng.uniform(0,1,n)
 t=np.pi*(rand()*2-1)
 nx,ny=np.cos(t),np.sin(t)
 a,b=np.maximum(abs(nx),abs(ny)),np.minimum(abs(nx),abs(ny))
 b=np.maximum(.00001,b)
 offset=(rand()*2-1)*1.32
 width=np.exp(-.54+rand()*2.1)
 width=np.where(rand()>.45,width,18.)
 # A random fraction of fully aligned geometry. A competent filter
 # should leave level horizons largely alone.
 nx[0::8]=1;ny[0::8]=0;a[0::8]=1;b[0::8]=.0001
 i1=np.exp(-4.9+rand()*4.68)
 i2=i1+np.exp(-3.4+4.42*rand())
 i2[::9]*=2.58
 flip=rand()>.5
 top=np.where(flip,i1,i2)
 bottom=np.where(flip,i2,i1)
 # exact area under a diagonally cut pixel by integrating a pair of uniforms
 def alpha(x):
    u=x+(a+b)*.5
    return .5*(np.maximum(0,u)**2-np.maximum(0,u-a)**2-np.maximum(0,u-b)**2+np.maximum(0,u-a-b)**2)/(a*b)
 cov=sat(alpha(offset)-alpha(offset-width))
 expected=tone(top)*cov+tone(bottom)*(1-cov)
 def sample(x,y):
    d=x*nx+y*ny+offset
    return np.where((d>0)&(d<width),top,bottom)
 c=sample(0,0)
 def tap(x,y):
    u=np.floor(x);v=np.floor(y);s=x-u;t=y-v
    return ((1-s)*sample(u,v)+s*sample(u+1,v))*(1-t)+((1-s)*sample(u,v+1)+s*sample(u+1,v+1))*t
 def evaluation(vector,base=False,details=False):
    rad,reach,diag,cross,pivot,begin,end,curve,protect,hint=vector
    cols=[tap(j*rad,k*rad) for j,k in [(-1,-1),(1,1),(1,-1),(-1,1)]]
    lum=lambda x:x/(x+.22)
    l=[lum(v) for v in cols]
    a=l[0]-l[1];b=l[2]-l[3]
    m=np.sqrt(2*(a*a+b*b))
    x=(a+b)*reach/np.maximum(.001,m);y=(b-a)*reach/np.maximum(.001,m)
    p=tap(x,y);q=tap(-x,-y)
    cc=lum(c)
    high=np.maximum.reduce([*l,cc]);low=np.minimum.reduce([*l,cc])
    alpha=smooth(.07,.61,m)
    contrast=smooth(begin,end,high-low)
    mean=sum(cols)*.25
    if base:
      u=p/(.18+p);v=q/(.18+q);d=c/(.18+c)
      aw=1-.77*smooth(.21,.62,abs(u-d));bw=1-.77*smooth(.21,.62,abs(v-d))
      k=(p*aw+q*bw+c*.54)/(.54+aw+bw)
      sm=c+(k-c)*.73*alpha
      blend=sm+(mean-sm)*(.49-.362*alpha)
      out=c+(blend-c)*contrast
    else:
      delta=abs(lum(p)-lum(q))
      diff=sat(delta/np.maximum(.0001,high-low))
      side=contrast*alpha*(cross+protect*diff)
      ring=contrast*(diag+(hint-diag)*alpha)
      a=side/(1+p/pivot)**curve
      b=side/(1+q/pivot)**curve
      w=(1-2*side-ring)/(1+c/pivot)**curve
      m=ring/(1+mean/pivot)**curve
      out=(w*c+a*p+b*q+mean*m)/np.maximum(.0001,w+a+b+m)
    dist=tone(np.maximum(0,out))-expected
    norm=abs(tone(top)-tone(bottom))
    mask=np.where(((cov<.001)|(cov>.999)),2.2,1)
    score=np.mean(mask*dist*dist/np.maximum(norm,.04))
    if details:
      print('rms and 95th %',np.sqrt(np.mean(dist*dist)),np.percentile(abs(dist),95),'interior',np.sqrt(np.mean(dist[(cov==0)|(cov==1)]**2)),flush=True)
    return score*1000
 return evaluation
old=[.78,1.209,.31,.125,.5,.08,.41,.68,.05,.065]
e=build(5500,1509)
prev=e(old,True,True)
best=old
print('old',prev,'initial',e(old,False,True),flush=True)
bounds=[(.832,.928),(.87,1.74),(.12,.56),(.008,.21),(.035,1.4),(.046,.096),(.21,.45),(1.,1.),(-.06,.163),(.012,.195)]
def loss(v):
 penalty=125*max(0,2*(v[3]+max(0,v[8]))+v[9]-.9)**2
 return e(v)+penalty
if __name__=='__main__':
 for i in range(3):
    res=minimize(loss,best,method='L-BFGS-B',bounds=bounds,options=dict(maxiter=16))
    best=res.x
    print('optimum',res.fun,np.round(best,4),flush=True)
    e=build(11300,129+i*43)
 verify=build(84129,1878)
 print('validation',verify(old,True,True),verify(best,False,True))
