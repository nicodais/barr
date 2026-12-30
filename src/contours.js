import { glsl } from './glsl.js'

// A four-corner estimate of the direction of a silhouette. Compress the
// luminance before finding the tangent so specular peaks on chrome do not
// control the entire shape. zw hold confidence and local contrast.
export const contour = `fn contour(nw:vec3f,se:vec3f,ne:vec3f,sw:vec3f,c:vec3f)->vec4f{
 let eye=vec3f(.24,.66,.1);
 let lum=max(vec4f(0.),vec4f(dot(eye,nw),dot(eye,se),dot(eye,ne),dot(eye,sw)));
 let l=lum/(lum+vec4f(.22));
 let a=l.x-l.y;
 let b=l.z-l.w;
 let tangent=vec2f(a+b,b-a);
 let m=length(tangent);
 let center=max(dot(c,eye),0.);
 let light=center/(.22+center);
 let low=min(light,min(min(l.x,l.y),min(l.z,l.w)));
 let high=max(light,max(max(l.x,l.y),max(l.z,l.w)));
 let line=smoothstep(.07,.61,m);
 return vec4f(tangent*(1.19/max(m,.001)),line,high-low);
}`

// The two samples along the edge estimate how much of a pixel the
// foreground covers. Reciprocal luminance weights suppress the bright
// fringe of a chrome rail against a dark window in the HDR scene.
// The four original taps are also used by the highlight pass.
export const resolve = `fn resolveContour(c:vec3f,mean:vec3f,p:vec3f,q:vec3f,edge:vec4f)->vec3f{
 let tone=vec3f(.24,.66,.1);
 let u=max(.0,dot(p,tone));
 let v=max(.0,dot(q,tone));
 let delta=abs(u/(.22+u)-v/(.22+v));
 let confidence=clamp(delta/max(edge.w,.0001),0.,1.);
 let contrast=smoothstep(.046,.21,edge.w);
 let side=contrast*edge.z*(.168+.163*confidence);
 let ring=contrast*(.205-.136*edge.z);
 let a=side/(.165+u);
 let b=side/(.165+v);
 let w=(1.-2.*side-ring)/(.165+max(.0,dot(c,tone)));
 let s=ring/(.165+max(.0,dot(mean,tone)));
 return (w*c+a*p+b*q+s*mean)/(w+a+b+s);
}`

function asGLSL(code) {
  return code
    .replace(
      /fn (\w+)\(([^)]+)\)->(vec[34])f/,
      (_, fn, params, t) =>
        t +
        ' ' +
        fn +
        '(' +
        params
          .split(',')
          .map((arg) => {
            const [name, kind] = arg.split(':')
            return kind.slice(0, -1) + ' ' + name
          })
          .join(',') +
        ')',
    )
    .replace(/vec([234])f/g, 'vec$1')
    .replace(
      /let (\w+)=/g,
      (_, k) =>
        (['eye', 'tone'].includes(k)
          ? 'vec3'
          : k === 'tangent'
            ? 'vec2'
            : k === 'lum' || k === 'l'
              ? 'vec4'
              : 'float') +
        ' ' +
        k +
        '=',
    )
}
// Restore fine low-contrast relief from the same four HDR samples. Keep
// high-contrast silhouettes, specular highlights and moving dust soft.
export const clarity = `fn clarity(col:vec3f,src:vec3f,mean:vec3f,blur:f32)->vec3f{
 let detail=src-mean;
 let base=max(vec3f(0.),min(src,mean));
 let bound=vec3f(.003)+.103*base;
 let ratio=dot(abs(detail),vec3f(.24,.66,.1))/(.042+dot(base,vec3f(.24,.66,.1)));
 let strength=(1.-smoothstep(.19,.67,ratio))*(1.-smoothstep(.001,.006,blur));
 return col+strength*clamp(.41*detail,-bound,bound);
}`
export const contourGL = [
  asGLSL(contour),
  asGLSL(resolve),
  glsl(clarity, ['detail', 'base', 'bound']),
].join('\n')
