import { stain } from './weathering.js'
import { reflectionSource } from './window-view.js'
import { nodeCopy } from './material-link.js'
import { squashGPU } from './sidewall.js'
import {
  wgslFn,
  uniform,
  texture,
  attribute,
  positionGeometry,
  normalGeometry,
  vec3,
  vec2,
  smoothstep,
  mix,
  normalWorldGeometry,
  cameraPosition,
  positionWorld,
  dot,
  reflect,
  atan,
  asin,
} from 'three/tsl'

// Body coordinates keep the grit, paint flakes and rally graphics glued to the sheet metal.
const finish =
  wgslFn(`fn rallyFinish(p:vec3f,n:vec3f,paint:vec3f,livery:vec3f,wrap:f32,pattern:f32,grit:f32,wear:f32,film:vec4f,damage:f32)->vec4f{
 let panel=abs(n);
 let x=p.x+p.z;
 var color=paint;
 let sweep=p.y+.16-.28*smoothstep(.03,1.52,-p.z);
 let band=mix(sweep,p.x-.22,smoothstep(.5,.8,panel.y));
 let aa=clamp(.46*fwidth(band),.001,.025);
 let wide=1.-smoothstep(.129-aa,.129+aa,abs(band));
 let flash=1.-smoothstep(.067-aa,.067+aa,abs(band-.018));
 let pin=1.-smoothstep(.01-aa,.01+aa,abs(band+.092));
 if(wrap<0.){
  let belt=p.y+.295-.036*(1.-smoothstep(-.7,.52,p.z));
  let sideMask=smoothstep(.88,.98,panel.x)*(1.-smoothstep(.74,.85,abs(p.z)));
  let edge=max(.002,fwidth(belt));
  let trim=1.-smoothstep(.046-edge,.046+edge,abs(belt+.014));
  let orange=1.-smoothstep(.015-edge,.015+edge,abs(belt-.011));
  let vinyl=mix(vec3f(.025,.022,.019),vec3f(.81,.139,.027),orange);
  color=mix(color,vinyl,sideMask*trim);
 }else if(wrap>0.){
  let vinyl=mix(vec3f(.012,.015,.019),livery,flash);
  color=mix(color,mix(vinyl,vec3f(.92),pin),wide*smoothstep(.61,.91,max(panel.x,max(panel.y,panel.z))));
 }
 ${stain}
}`)
// The special edition uses the four strips from its original generated atlas.
function atlas(artwork) {
  const p = positionGeometry,
    n = normalGeometry
  const w = n.abs().pow(8)
  const sx = p.x.oneMinus().mul(0.5).clamp(0.006, 0.994)
  const sy = p.y.negate().add(1.18).div(1.74).clamp(0.006, 0.994)
  const sz = p.z.add(2.3).div(4.6).clamp(0.002, 0.998)
  const sideX = n.x.greaterThan(0).select(sz.oneMinus(), sz)
  const sideY = sy.add(n.x.greaterThan(0).select(0, 1)).mul(0.28125)
  const endX = n.z.greaterThan(0).select(sx.oneMinus(), sx.add(1)).mul(0.5)
  const sample = (x, y) => texture(artwork, vec2(x, y.oneMinus())).rgb
  const side = sample(sideX, sideY)
  const top = mix(
    vec3(0.0018, 0.0091, 0.144),
    sample(sz, sx.mul(0.25).add(0.5625)),
    smoothstep(-0.05, 0.05, n.y),
  )
  const end = sample(endX, sy.mul(0.1875).add(0.8125))
  return side
    .mul(w.x)
    .add(top.mul(w.y))
    .add(end.mul(w.z))
    .div(dot(w, vec3(1)).max(0.0001))
}
const stripe = [
  [0, 0, 0],
  [0.99, 0.112, 0.012],
  [0.012, 0.59, 0.51],
  [0.045, 0.16, 0.78],
  [0.99, 0.6, 0.068],
]
export function coachwork(g, maps) {
  const wear = uniform(0.09),
    damage = uniform(0),
    dirt = uniform(0.11)
  let root
  const convert = (old) => {
    const key = old.customProgramCacheKey()
    const body = key.startsWith('shamal-')
    const windowPane = old.isMeshPhysicalMaterial && old.transparent
    const rubber =
      !!old.compression ||
      (old.roughness > 0.91 && old.color?.getHex() < 0x454545)
    const brake = old.emissiveIntensity === 0.36
    if (!windowPane && !body && !rubber && !brake) return old
    const m = nodeCopy(g.rig.renderer.library, old)
    if (!m) return old
    const p = positionGeometry
    const panelUV = vec2(p.x.add(p.z), p.y)
    const grain = texture(maps[2], panelUV.mul(1.2))[maps.pigment]
    const pattern = texture(maps[0], panelUV.mul(vec2(0.38, 0.62))).r
    const base = old.shamalArtwork
      ? atlas(old.shamalArtwork)
      : uniform(old.color)
    if (body) {
      const choice = key.startsWith('shamal-wrap-')
        ? Number(key.split('-')[2])
        : key.startsWith('shamal-rally-v1')
          ? -1
          : 0
      const pigment = finish(
        p,
        normalGeometry,
        base,
        vec3(...(stripe[choice] || stripe[0])),
        choice,
        pattern,
        grain,
        wear,
        uniform(g.sandFilm),
        damage,
      ).toVar()
      m.colorNode = pigment.rgb
      if (old.shamalFilm) {
        const st = vec2(
          p.x.sign().mul(p.z).div(-5.2).add(0.5),
          p.y.div(1.024).add(0.547),
        ).clamp(0.001, 0.999)
        const film = texture(old.shamalFilm, st)
        const mask = smoothstep(0.73, 0.91, normalGeometry.x.abs())
          .mul(smoothstep(0.72, 0.85, p.x.abs()))
          .mul(smoothstep(0.254, 0.28, p.y).oneMinus())
        m.colorNode = mix(
          pigment.rgb,
          film.rgb.mul(pigment.a.mul(0.46).oneMinus()),
          film.a.mul(mask),
        )
      }
      m.roughnessNode = mix(0.218, 0.88, pigment.a)
      m.clearcoatNode = pigment.a.oneMinus().mul(0.94)
      m.clearcoatRoughnessNode = mix(0.085, 0.79, pigment.a)
      m.metalness = 0.29
      m.envMapIntensity = 1.18
    } else if (windowPane) {
      // A blue-tinted sky reflected at grazing angles and fine dust at the seals.
      const grazing = dot(
        cameraPosition.sub(positionWorld).normalize(),
        normalWorldGeometry,
      )
        .abs()
        .oneMinus()
        .pow(3)
      const edge = smoothstep(0.37, 0.76, p.y).oneMinus().mul(pattern)
      const film = dirt.mul(edge.add(0.12)).mul(0.33)
      m.colorNode = mix(
        vec3(0.009, 0.019, 0.023),
        vec3(0.31, 0.23, 0.146),
        film,
      )
      m.roughnessNode = film.mul(0.6).add(0.102)
      m.metalness = 0.31
      m.opacityNode = grazing.mul(0.1).add(0.883)
      m.clearcoatRoughness = 0.088
      m.envMapIntensity = 0.77
      const ray = reflect(
        positionWorld.sub(cameraPosition).normalize(),
        normalWorldGeometry,
      ).toVar()
      const angle = atan(ray.x, ray.z).div(Math.PI * 2)
      const uv = vec2(
        angle.add(0.735).fract().mul(0.94),
        asin(ray.y.clamp(0, 1)).mul(0.85).clamp(),
      )
      const sky = texture(g.rig.sky.material.uniforms.uCirrus.value, uv).level(
        0,
      ).r
      const skyline = texture(g.glass.map, vec2(angle, 0.5)).level(0)
      m.emissiveNode = wgslFn(reflectionSource)(
        ray,
        skyline,
        uniform(g.sunDir),
        sky,
        grazing,
      ).mul(film.oneMinus())
    } else if (rubber) {
      if (old.compression)
        m.positionNode = wgslFn(squashGPU)(p, uniform(old.compression))
      if (old.compression) {
        const pocket = attribute('rubberMask', 'vec2')
        const k = uniform(old.deposits)
        const mask = pocket.x
          .mul(k.x.mul(0.274).add(0.042))
          .add(pocket.y.mul(k.y).mul(0.698))
          .min(0.81)
        m.colorNode = mix(base, vec3(0.218, 0.108, 0.045), mask)
      } else {
        const sand = texture(maps[2], p.zy.mul(1.9))[maps.pigment]
        m.colorNode = mix(
          base,
          vec3(0.235, 0.132, 0.063),
          sand.mul(dirt).mul(0.78),
        )
      }
      m.roughness = 0.88
    } else if (brake) {
      m.emissiveNode = uniform(old.emissive).mul(
        uniform(0.47).onRenderUpdate(() =>
          (g.highlights?.state?.control || g.input.vehicle).brake > 0.05 ||
          (g.highlights?.state?.control || g.input.vehicle).handbrake > 0.1
            ? 3.3 * (1 - damage.value * 0.34)
            : 0.51 * (1 - damage.value * 0.6),
        ),
      )
    }
    return m
  }
  return () => {
    if (root !== g.view.root) {
      const materials = new Map()
      root = g.view.root
      root.traverse((o) => {
        if (
          o.userData.bespoke ||
          !o.isMesh ||
          !o.material?.isMeshStandardMaterial
        )
          return
        o.receiveShadow = true
        const old = o.material
        if (!materials.has(old)) materials.set(old, convert(old))
        o.material = materials.get(old)
      })
    }
    damage.value = g.paintDamage.value
    wear.value = g.sandWear.value
    dirt.value = 0.11 + (0.31 * (wear.value - 0.08)) / 0.58
  }
}
