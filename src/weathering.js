import { glsl } from './glsl.js'
// Both renderers use the same grain, dust colour, arch occlusion and
// per-wheel deposits. The pigment travels in panel space with the paint.
export const stain = ` let hub=vec2f(abs(p.z)-1.45,p.y+.534);
 let liner=(1.-smoothstep(.55,.65,length(hub)))*(1.-smoothstep(.88,.94,abs(p.x)));
 let splash=1.-smoothstep(-.54,.13,p.y+.025*sin(x*18.)+.15*(pattern-.5));
 let side=1.-smoothstep(-.53,-.23,p.y);
 let axle=mix(film.zw,film.xy,smoothstep(-1.28,1.17,p.z));
 let silt=mix(axle.x,axle.y,smoothstep(-.55,.55,p.x));
 let arch=1.-smoothstep(.01,.285,abs(length(hub)-.545));
 let streak=smoothstep(.415,.795,grit+pattern*.31);
 let tail=1.-smoothstep(.015,.23,abs(p.y+.12+.36*hub.x+.078*(pattern-.5)));
 let spray=panel.x*silt*(.32*arch+.24*tail)*(.34+.66*streak);
 let weather=spray+splash*(.194+.48*silt+.21*wear)+side*(.052+.143*wear)+pow(panel.y,5.)*.045;
 let powder=clamp(.018+weather*(.34+pattern*.5+grit*.53),.0,.65);
 let fleck=smoothstep(.59,.8,grit);
 color*=1.+(.005+.034*fleck)*(1.-splash);
 let stripe=p.y+.19+.067*x+.008*(pattern-.5);
 let chip=1.-smoothstep(.001,.009,abs(stripe));
 let gouge=1.-smoothstep(.002,.012,abs(stripe+.043-.024*p.z));
 let scuff=(chip+.66*gouge)*smoothstep(.1,.8,damage)*smoothstep(.19,.54,grit+pattern*.26)*panel.x;
 color=mix(color,vec3f(.24,.207,.18),min(.82,scuff));
 let stained=mix(color,vec3f(.435,.251,.133)*(.74+grit*.47),powder);
 let ao=(1.-.92*liner)*(1.-.38*side);
 return vec4f(stained*ao,powder);`
const body = `fn looseSandOnPaint(p:vec3f,n:vec3f,tint:vec3f,pattern:f32,grit:f32,wear:f32,film:vec4f,damage:f32)->vec4f{
 let panel=abs(n);
 let x=p.x+p.z;
 var color=tint;
 ${stain}
}`
export const stainGL = glsl(
  body,
  ['panel', 'color', 'stained'],
  ['hub', 'axle'],
)
