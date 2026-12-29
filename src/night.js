import { TextureLoader, DataTexture } from 'three/webgpu'

// One placeholder on daylight runs. The night sky is fetched only when
// the light fades (or the player starts in moonlight). The image is
// packed with the offline build and shared by both renderers.
export const emptySky = new DataTexture(new Uint8Array(4), 1, 1)
emptySky.needsUpdate = true
export function starlight(game) {
  const entry = game.rig.sky.material.uniforms.uGalaxy
  let pending
  return (game.starlight = () => {
    if (!pending) {
      pending = new TextureLoader()
        .loadAsync(window.shamalAsset('/field/galaxy.webp'))
        .then((t) => {
          t.name = 'Desert sky'
          entry.value = t
          if (game.stars) game.stars.value = t
          return t
        })
        .catch(() => null)
    }
    return pending
  })
}

export const discUv = `fn moonCoord(eye:vec3f,source:vec3f)->vec2f{
 let across=normalize(vec3f(source.z,.00001,-source.x));
 let up=cross(source,across);
 let q=vec2f(dot(eye,across),dot(eye,up));
 return vec2f(.0625)+clamp(q*4.,vec2f(-.056),vec2f(.056));
}`
export const stellar = `fn heavens(rgb:vec3f,stars:vec3f,terrain:f32,ray:vec3f,source:vec3f,night:f32,cloud:f32,haze:f32)->vec3f{
 let elevation=smoothstep(.0,.133,ray.y);
 let exposure=smoothstep(.32,.924,night);
 let air=1.-smoothstep(.045,.52,ray.y);
 let d=length(ray-source);
 let glare=1.-smoothstep(.0,.32,d);
 let veil=smoothstep(.39,.85,cloud);
 // Equal-area hemisphere. The apparent diameter of a point star
 // depends on pixel coverage and brightness, not atlas resolution.
 let pos=ray.xz*62./sqrt(1.+max(0.,ray.y));
 let cell=floor(pos);
 let hash=fract(vec3f(cell.x,cell.y,cell.y)*vec3f(.1031,.103,.0973));
 let rand=hash+vec3f(dot(hash,hash.yzx+vec3f(33.33)));
 let pick=fract((rand.xxy+rand.yzz)*rand.zyx);
 let c0=fract(pos)-vec2f(.15)-pick.xy*.7;
 let pixel=clamp(length(fwidth(pos))*.532,.016,.145);
 let r2=dot(c0,c0)/(pixel*pixel+.00028);
 let energy=smoothstep(.52,1.,pick.z);
 let strength=.09*energy+.69*pow(energy,16.);
 let halo0=.12*energy*max(0.,1.-.28*r2);
 let tone=mix(vec3f(1.,.79,.54),vec3f(.59,.76,1.),pick.x);
 let highlight=tone*(1.-smoothstep(.02,.84,r2)+halo0)*strength;
 let light=stars*stars*.86+highlight;
 let space=vec3f(.0031,.006,.024)+vec3f(.012,.022,.041)*air;
 let layer=light*(1.-.96*glare)*(1.-.83*veil)*(1.-.86*haze)*(.56+.44*elevation);
 let band=vec3f(.014,.021,.058)*veil;
 let halo=vec3f(.42,.578,.955)*(.087*glare*glare+.017/(.026+3.7*d));
 let moon=vec3f(1.,.98,.914)*(.18+3.36*terrain*terrain);
 let width=clamp(fwidth(d),.0003,.0056);
 let disc=1.-smoothstep(.013-width,.013+width,d);
 let c=space+layer+band+halo*(1.-.57*veil)+moon*disc;
 return mix(rgb,c,exposure*elevation);
}`
