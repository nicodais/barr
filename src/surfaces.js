// Single source for the WebGPU and WebGL materials. The compatibility
// build converts the declarations to GLSL without changing the equations.
// Texture derivatives are evaluated after the domain warp. The microscopic
// ridges thus blend into the next mip as the viewing angle gets shallower.
// Slow bends and a second shorter field keep defects from lining up across
// repeated patches. No clock is involved in the shape of resting sand.
export const sandDomain = `fn flowUV(q:vec2f,bed:vec4f,bank:vec4f)->vec2f{
 let crossFlow=sin(.29*q.y+.082*q.x+2.47*bed.g);
 let u=q.x+2.64*bed.r+.93*bed.b+.186*bank.r+.49*crossFlow;
 let v=q.y+2.11*bed.g+.257*bank.g+.63*sin(.243*q.x+3.12*bed.r);
 return vec2f(u,v)*.0625;
}`

// A second population of much broader, less regular sand ridges. Reuse
// the slope/height tile at roughly a metre between crests. A crosswind
// and low frequency bends keep them out of phase with the fine ripples.
export const sheetDomain = `fn sheetUV(q:vec2f,bed:vec4f)->vec2f{
 let u=q.x+.17*q.y+2.93*bed.r+1.25*bed.g+.39*bed.b;
 let v=q.y-.23*q.x+1.45*bed.g+.54*bed.r;
 return vec2f(u*.0178+.23,v*.017+.37);
}`

// World-locked relief only on the fine patch. Leave the contact plane
// and every freshly stamped tread alone. Fade to zero well inside the
// patch even just before its 8 m recenter, including on the compact grid.
export const sheetLift = `fn bedRise(range:f32,cut:f32,bed:vec4f,profile:f32)->f32{
 let span=smoothstep(1.96,3.24,range)*(1.-smoothstep(4.3,7.75,range));
 let loose=1.-smoothstep(.001,.018,abs(cut));
 let rise=(profile-.50196)*(.039+.027*bed.g)+.019*(bed.b-.5);
 return clamp(rise,-.018,.018)*span*loose;
}`

// A driver's distance, using the same raw iron and softness samples the
// tyres use, read from the local shadow atlas. Neutral outside its range.
export const sandSort = `fn sorting(p:vec2f,truck:vec2f,tile:vec2f,layer:vec4f,bank:vec4f)->vec2f{
 let coverage=smoothstep(.0001,.0038,tile.y)*(1.-smoothstep(94.,184.,length(p-truck)));
 let streak=(layer.g-.5)*.083+(bank.r-.5)*.064;
 let hollow=smoothstep(.36,.79,layer.r*.54+layer.g*.31+bank.r*.15);
 let loose=smoothstep(.155,.644,tile.x+streak+.16*hollow);
 return mix(vec2f(.48,.43),vec2f(loose,tile.y),coverage);
}`

export const waves = `fn swells(q:vec2f,bed:vec4f,bank:vec4f,uv:vec2f,profile:vec3f,drift:vec3f,dip:f32,grade:f32,loose:f32) -> vec4f {
 // Long, wind-aligned streaks break into patches of loose sand. The
 // integrated field supplies detail without a bank of periodic waves.
 let bend=(bed.r-.5)*1.34+(bed.g-.5)*.85+(bed.b-.5)*.42;
 let shear=bed.g+bank.r*.43+bed.a*.23-.83;
 let body=clamp(bend*.54+.33*sin(.147*q.x-.063*q.y+1.65*shear)+.36*shear,-1.08,1.08);
 let shelf=1.-2.*smoothstep(.05,.34,abs(bank.r-.37-.23*shear));
 let pocket=smoothstep(-.47,.53,body*.45+.45*shear+.79*(bank.g-.5)+.3*(bank.b-.5));
 // Windward granules pile up into distinct sharp crests. The steeper
 // leeward grains slide downhill and obliterate most of those ripples.
 let lee=smoothstep(.065,.49,dip);
 let sweep=1.-smoothstep(.17,.57,grade);
 let shoal=smoothstep(-.29,.37,.87*shear-.35*body+.65*(bed.b-.5));
 let wash=smoothstep(.14,.68,body-.31*shear+.26*(bank.r-.5));
 // Do not stack two evenly spaced sets of crests. In the hollow the
 // loose surface breaks up, revealing the larger, partly buried ribs.
 let mantle=(.22+.83*shoal)*(.98-.31*pocket)*(.92+.23*loose)*(1.-.31*lee);
 // A 25 cm crest cannot be resolved past two pixels per period. Mips
 // filter the bed itself, and this rolloff keeps its bright edge stable.
 let clear=1.-.95*smoothstep(.047,.136,16.*fwidth(uv.x));
 // The sheltered side fills with fines. Keep a scalloped transition
 // back to sharp ribs where the wind exposes the denser sand beneath.
 let veil=smoothstep(.32,.74,.39*bed.a+.43*bank.g+.18*bank.b+.18*lee+.21*wash);
 let gain=(.4+.74*pocket)*(.52+.48*sweep)*(1.-.67*lee)*(.87+.43*loose)*(1.-.54*veil)*(.84+.16*shelf)*clear;
 let broad=(drift.z-.50196)*mantle;
 // Recover the physical gradient after bending the ripple field. A slanted
 // ridge faces the light with its actual cross-slope, even around a fork.
 // The screen-to-world differential cancels in the product Jq^-T Ju^T.
 let dx=dpdx(q);
 let dy=dpdy(q);
 let det=dx.x*dy.y-dy.x*dx.y;
 let orientation=sign(det)/max(abs(det),1e-8);
 let slope=(profile.xy-vec2f(.50196))*vec2f(.93,.54);
 // Match the height scale of bedRise. At grazing light an exaggerated
 // sheet derivative adds a second set of bright lines across the grains.
 let sheet=(.039+.027*bed.g)*broad+.077*(bed.b-.5)+.024*(bank.r-.5)+.012*(bank.g-.5);
 let dhx=dot(slope,dpdx(uv))*16.+dpdx(sheet);
 let dhy=dot(slope,dpdy(uv))*16.+dpdy(sheet);
 let gradient=vec2f(dhx*dy.y-dhy*dx.y,dx.x*dhy-dy.x*dhx)*orientation;
 let safe=mix(slope,gradient,.87);
 // As fine relief filters away the broad field takes over. Carry the
 // 0.17 crosswind bend of sheetUV into the long crests.
 let driftGain=mantle*(.22-.16*clear);
 let ridgeX=driftGain*(drift.x-.50196);
 let sx=clamp(safe.x*gain+ridgeX,-.42,.42);
 let sy=clamp(safe.y*gain+.17*ridgeX+.58*driftGain*(drift.y-.50196),-.28,.28);
 let coarse=.092*(bank.g-.5)+.082*(bank.b-.5)+.086*(bed.a-.5);
 let height=(profile.z-.50196)*gain;
 let sortedRim=smoothstep(.045,.32,height)*(.78+.22*sweep);
 // Fine bright sand spills across the crest while denser grains gather
 // on the scoured face. The same sorting remains visible in diffuse sky.
 let scour=smoothstep(.045,.29,drift.x-.50196-.44*broad)*mantle;
 let fines=smoothstep(.13,.68,.78*shear+.72*(bed.r-.5)+.32*(bank.b-.5)+.41*broad+height*.28);
 let streak=.125*shelf*(.23+.77*pocket)-.134*scour-.079*fines;
 let ripple=.35*height+.096*sx+coarse*1.21-.031*sortedRim+.21*broad+streak+.041*veil;
 return vec4f(body*1.14+.65*broad-.34*scour-.31*fines,sx,ripple,sy);
}`

// Granite and quartz catch the light at different angles. The table is
// mipmapped, so fine highlights average out before they can shimmer at speed.
export const grains = `fn mineralGrain(q:vec4f,fines:vec4f,ray:vec3f,key:vec3f,up:vec3f,pressed:f32,cover:f32)->vec4f{
 let x=q.a-.5;
 let y=q.b-.5;
 let fleck=fines.a-.5;
 let quartz=smoothstep(.60,.93,.65*q.a+.35*fines.b);
 let iron=smoothstep(.69,.95,.61*q.b+.39*q.g);
 let shade=1.+.155*x+.119*y+.315*fleck+.106*(q.r-.5)-.27*iron;
 let clear=(1.-cover*.92)*(1.-.66*pressed)*smoothstep(-.04,.15,key.y);
 let halfway=normalize(key-ray+vec3f(.00005,.00001,.00002));
 let facet=normalize(up+vec3f(y*.36,0.,x*.31));
 let spec=pow(max(0.,dot(halfway,facet)),24.);
 let flint=smoothstep(.72,.94,fines.b*.52+q.a*.48);
 let light=quartz*clear*(.054+.65*spec+.64*spec*spec*flint)*smoothstep(-.18,.18,dot(key,up));
 return vec4f((y*.145+fleck*.265)*(1.-.4*pressed),(x*.145+(fines.b-.5)*.185)*(1.-.4*pressed),shade,light);
}`

export const mineralColor = `fn ochre(base:vec3f,field:vec4f,sun:vec3f,N:vec3f,scan:f32,grains:f32,tread:f32,shade:f32,sorted:vec2f) -> vec3f {
 let iron=smoothstep(.036,.24,base.r-base.b);
 let incidence=dot(N,sun);
 let lee=1.-smoothstep(-.19,.26,incidence);
 let mineral=mix(base,base*vec3f(1.045,.964,.917)+base.r*vec3f(.012,.035,.022),iron);
 let pale=vec3f(1.)+vec3f(.131,.202,.305)*field.x;
 // The sky dominates the lee, especially on a bank seen at sunset.
 let grazing=smoothstep(-.045,.115,sun.y)*(1.-smoothstep(.33,.78,sun.y));
 let bank=smoothstep(.004,.139,1.-N.y);
 let litSlope=smoothstep(.11,.41,incidence)*bank;
 let patina=vec3f(1.)+grazing*(litSlope*vec3f(.144,.113,.042)-lee*(.23+.77*bank)*vec3f(.337,.195,.019));
 let layers=clamp(.482+scan*1.07+grains*.628,.56,1.48);
 // Diffuse skylight still reveals the narrow lee face in shadow.
 let cavity=1.-.057*min(1.,abs(field.y)*5.)*lee;
 let moved=(vec3f(1.)+field.w*vec3f(.21,.25,.32))*(1.+field.z*cavity)*cavity;
 let occluded=shade*smoothstep(-.089,.26,incidence);
 let shadow=mix(vec3f(1.),vec3f(.234,.385,.636),occluded);
 // Pale compact bands cross the ochre wind deposits. The near bed
 // has the same material identity when covered in compressed tracks.
 let rust=(sorted.y-.43)*.35;
 let coat=vec3f(1.)+(sorted.x-.48)*vec3f(.167,-.08-rust,-.245-rust);
 return mineral*coat*pale*patina*layers*shadow*mix(moved,vec3f(.748,.704,.678),clamp(tread,0.,1.));
}`
export const atmosphere = `fn desertAir(ray:vec3f,sun:vec3f,key:vec3f,blue:vec3f,fog:vec3f,cloud:f32,haze:f32,night:f32)->vec3f {
 let h=max(ray.y,0.);
 let daylight=1.-night;
 let low=1.-smoothstep(.13,.62,sun.y);
 let beam=smoothstep(-.055,.06,sun.y)*daylight;
 let mu=clamp(dot(ray,sun),-1.,1.);
 let mu0=max(0.,mu);
 let mie=pow(.046/(1.046-mu),1.36);
 let viewDepth=exp(-h*(16.8-4.2*haze-2.1*low));
 let warmth=vec3f(1.12,.605,.28);
 let air=mix(blue*vec3f(.58,.72,.91),vec3f(.025,.134,.31),(.89-.49*low)*daylight);
 let top=air*(.76+.24*mu*mu);
 let horizon=fog*(1.+.06*daylight)+warmth*(.06+.19*pow(mu0,6.))*low*beam;
 var c=mix(top,horizon,viewDepth);
 let light=mix(vec3f(1.,.96,.88),mix(key,warmth,.38),low);
 c+=light*beam*((.026+.16*haze)*pow(mu0,11.)+mie*.48);
 let thickness=cloud*mix(1.04,.66,haze)*smoothstep(.0,.07,h)*(1.-smoothstep(.78,.94,h));
 let cloudBase=mix(vec3f(.64,.62,.61),vec3f(1.22,.655,.413),low);
 let cloudLit=(cloudBase+vec3f(.74,.48,.26)*pow(mu0,5.)+light*mie*.97)*(.025+.96*daylight);
 let shadow=1.-.43*smoothstep(.29,.87,thickness);
 c=mix(c,cloudLit*shadow,clamp(1.14*thickness,0.,.92));
 let theta=length(ray-sun);
 let width=clamp(fwidth(theta),.0002,.004);
 let disc=1.-smoothstep(.009-width,.009+width,theta);
 let corona=.011/(.006+theta)+.78*exp(-theta*33.);
 let edge=1.-smoothstep(0.,.038,theta);
 c+=beam*(vec3f(1.,.85,.55)*disc*18.+light*(corona+edge*.85))*exp(-thickness*1.42);
 let star=fract(sin(dot(floor(ray*715.),vec3f(73.6,47.23,21.8)))*52334.46);
 c+=vec3f(smoothstep(.9986,.9999,star)*.37*smoothstep(.02,.28,h)*night);
 c+=night*vec3f(.49,.63,1.)*(disc*.94+pow(mu0,64.)*.095);
 return max(mix(fog,c,smoothstep(-.038,.021,ray.y)),vec3f(.0));
}`

// Compressed sand, soft banks and irregular wheel marks. Derivatives
// dissolve the narrow detail as it becomes smaller than a screen pixel.
export const wornLane = `fn wornLane(road:vec2f,field:vec4f,grit:f32)->vec3f{
 let offset=(road.x*255.-128.)*.125;
 let resolution=1.-smoothstep(.08,1.18,fwidth(offset));
 let crossfall=abs(offset+.22*field.x+.052*(grit-.5));
 let centre=1.-smoothstep(2.6,6.5,crossfall);
 let mark=abs(crossfall-1.02-.135*field.x);
 let parallel=abs(crossfall-2.22+.15*field.x);
 let rubber=1.-smoothstep(.05,.36,mark);
 let edge=1.-smoothstep(.0,.115,abs(mark-.257));
 let extra=1.-smoothstep(.05,.39,parallel);
 let polish=(1.-.27*rubber+.085*edge-.12*extra)*(.99+grit*.08);
 let pressure=mix(1.,polish,resolution*centre);
 let shade=mix(vec3f(1.),vec3f(.32,.39,.51),road.y);
 return shade*pressure*mix(vec3f(1.),vec3f(.93,.835,.765),centre);
}`

// At grazing incidence loose grains mask one another. The GL standard
// material has unit F90, so its direct specular scale is also the grazing
// reflectance used by the WebGPU sand lobe.
export const looseSandF90 = 0.129

// The fine grain layer transmits a little amber light on backlit crests.
// Approximate single scattering through a thin layer, attenuated by the
// terrain shadow and compaction in the tyre imprint.
export const lightThroughSand = `fn sandScatter(view:vec3f,n:vec3f,key:vec3f,cover:f32,packedSand:f32,bank:f32,face:vec3f,hemi:f32,ochre:vec3f)->vec3f{
 let rim=1.-smoothstep(.035,.58,abs(dot(n,view)));
 let phase=pow(max(0.,dot(view,key)),4.);
 let light=smoothstep(-.06,.11,key.y)*(1.-smoothstep(.33,.81,key.y));
 let slope=1.-smoothstep(.08,.48,abs(dot(n,key)));
 let strength=rim*(.13+.87*phase)*slope*light*(1.-.94*cover)*(1.-.9*packedSand);
 // Warm return from the opposite sunlit bank. The sky-visibility
 // field darkens narrow hollows but their reflected light is redder.
 let daylight=smoothstep(.012,.21,key.y);
 let facing=dot(face,key);
 let shade=1.-smoothstep(-.2,.17,facing);
 let opposing=clamp((1.-face.y)*4.8+hemi*.57,.0,1.);
 let rise=shade*(.21+.79*opposing)+.32*cover*(1.-shade);
 let bounce=ochre*vec3f(.305,.161,.075)*rise*daylight*(1.-.6*packedSand);
 // Granular surfaces also return light towards the source. At low
 // incidence this widens the sunward edge without bleaching shadows.
 let opposition=max(.0,dot(-view,key));
 let returnLight=pow(opposition,8.)*daylight*smoothstep(-.04,.26,facing)*(1.-cover);
 let sheen=ochre*vec3f(.085,.068,.044)*returnLight;
 return bounce+sheen+vec3f(.146,.061,.021)*strength*clamp(1.+bank*.37,.5,1.45);
}`

// Merge radiance from the photographic sky with the changing solar disc,
// atmosphere and cirrus. The plate stores log2(1+radiance) over four stops.
export const skylight = `fn skyRadiance(c:vec3f,hdr:vec3f,sun:vec3f,ray:vec3f,night:f32,haze:f32)->vec3f{
 let source=exp2(hdr*4.)-vec3f(1.);
 let y=dot(source,vec3f(.2126,.7152,.0722));
 let low=1.-smoothstep(.10,.62,sun.y);
 let film=source/(source+vec3f(1.5));
 let mask=smoothstep(.018,.22,ray.y)*(1.-night)*(1.-.6*haze);
 let tones=mix(vec3f(.79,.98,1.25),vec3f(1.25,.68,.365),low);
 let balance=mix(.29,.49,smoothstep(.18,.88,sun.y));
 let lit=c*clamp(.80+.24*y,.82,1.28)+film*tones*balance;
 return mix(c,lit,mask*.68);
}`

// Broad ambient occlusion remains on the real-time shadow tiers. Where
// dynamic maps are off, the actual car is projected onto both ground layers.
// Evaluate four wheel contacts as one vector, only inside the chassis
// envelope. No extra samplers or decal planes in the sand pass.
export const footprintShade = `fn shoe(p:vec3f,car:vec4f,tx:vec4f,tz:vec4f,load:vec4f,axis:vec4f)->f32{
  let delta=p-car.xyz;
  if(dot(delta,delta)>13.){return 1.;}
  let dx=vec4f(p.x)-tx;
  let dz=vec4f(p.z)-tz;
  let crossTyre=dx*axis.yyww-dz*axis.xxzz;
  let radius2=dx*dx+dz*dz;
  let pitch=mix(2.48,1.,car.w);
  // The sidewall blocks light from the sky across the full tyre
  // width. Keep a tight core inside a wider penumbra at the shoulder.
  let contact=max(vec4f(0.),vec4f(1.)-(4.17*radius2+6.91*crossTyre*crossTyre)*pitch);
  let halo=max(vec4f(0.),vec4f(1.)-2.31*pitch*radius2);
  return 1.-min(.77,dot(load,1.13*contact*contact+.42*halo*halo));
}`
export const chassisShade = `fn undercar(p:vec3f,car:vec4f,heading:vec2f,sun:vec3f,bodyMask:f32,enabledMask:f32,mountain:f32)->f32 {
 let delta=p-car.xyz;
 let right=vec2f(heading.y,-heading.x);
 let q=vec2f(dot(delta.xz,right),dot(delta.xz,heading));
 let span=vec2f(car.w,mix(.8,1.96,car.w));
 let under=length(max(abs(q)-span*.89,vec2f(0.)));
 let occlusion=(1.-smoothstep(.0,.87,under))*(1.-smoothstep(.87,1.83,abs(delta.y)));
 let toward=-dot(delta,sun);
 let distanceFade=(1.-smoothstep(24.,40.,toward))*smoothstep(-.86,.39,toward);
 let key=smoothstep(.01,.14,sun.y)*(1.-.88*mountain);
 return (1.-enabledMask*.55*occlusion)*(1.-.65*bodyMask*key*distanceFade);
}`

// The more distant slopes carry less contrast. Reddish rock faces retain
// warm grazing light while narrow drainage cuts take on the colour of the sky.
export const mountainColor = `fn ridgeHaze(ray:vec3f,n:vec3f,info:vec3f,cut:vec3f,sun:vec3f,fog:vec3f,dust:f32)->vec3f{
 let N=normalize(n*sign(n.y+.0000001));
 let crags=info.y;
 let high=smoothstep(.15,.87,sun.y);
 let detail=crags*smoothstep(.16,.78,info.z);
 let crosshill=normalize(vec3f(ray.z,.00001,-ray.x));
 let face=normalize(N+crosshill*((cut.r-.5)*detail*2.38)+vec3f(0.,(cut.g-.5)*detail*1.44,0.));
 // Keep overhead light from saturating every face of a distant crest.
 let sunlit=smoothstep(-.27+.38*high,.64+.39*high,dot(face,sun));
 let forward=pow(max(0.,dot(ray,sun)),7.);
 let dark=mix(vec3f(.354,.32,.413),vec3f(.211,.261,.437),crags);
 let ochre=mix(vec3f(1.16,.81,.59),vec3f(1.09,.814,.615),crags);
 let cavities=clamp(1.+(cut.b-.5)*detail*1.26,.48,1.55);
 let lee=1.-smoothstep(.02,.94,info.z);
 let sand=mix(vec3f(.391,.319,.38),vec3f(1.137,.765,.537),sunlit);
 let slope=mix(mix(dark,ochre,.035+.924*sunlit),sand,.56*(1.-crags))*cavities;
 let folded=(.18+.82*crags)*(cut.r-.51);
 let ridge=slope*(1.+high*(.26*folded-.19*lee-.045));
 // Fine airborne dust veils the back of the range. Separate the
 // far wall from the darker, warmer spurs at its feet.
 let depth=info.x*.5;
 let rangeFactor=(1.04-.56*depth)*mix(.64,1.,smoothstep(.07,.4,crags));
 let scale=smoothstep(-.043,.029,ray.y)*(.65+.35*smoothstep(.1,.65,info.z));
 let density=clamp(rangeFactor*(.29+.71*dust)*(.99-.39*forward)*scale,.0,.95);
 let mineral=ridge+vec3f(-.037,.022,.129)*depth*crags*(.4+.6*high);
 return fog*mix(vec3f(1.),mineral,min(.92,density*(1.+.17*high)));
}`

// Wide twin pools reflected off the grains directly behind the lamps.
// The local frame moves with the tailgate, including pitch and roll.
export const brakeReflection = `fn stopLamps(p:vec3f,normal:vec3f,rear:vec4f,axis:vec4f,back:vec4f)->vec3f{
 if(rear.w==0.){return vec3f(0.);}
 let d=p-rear.xyz;
 let x=dot(d,axis.xyz);
 let longitudinal=dot(d,back.xyz);
 let source=rear.xyz+axis.xyz*axis.w*sign(x);
 let beam=source-p;
 let spread=abs(x)-axis.w;
 let r2=dot(beam,beam);
 let incidence=max(0.,dot(normal,beam));
 let beamMask=smoothstep(-.4,.44,longitudinal)*(1.-smoothstep(1.43,3.9,longitudinal));
 let lobes=max(0.,1.-abs(spread)/(.75+.52*max(.0,longitudinal)));
 let cosine=incidence/sqrt(r2+.011);
 let glow=beamMask*lobes*cosine*rear.w/(.59+r2);
 return vec3f(1.,.052,.013)*glow;
}`
