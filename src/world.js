import { nodeCopy } from './material-link.js'
import { wallMap, surfaceMap } from './performance.js'
import { outcrop } from './finishes.js'
import {
  Float32BufferAttribute,
  MeshBasicNodeMaterial,
  RepeatWrapping,
  TextureLoader,
  SRGBColorSpace,
  DoubleSide,
} from 'three/webgpu'
import {
  vec2,
  vec3,
  vec4,
  attribute,
  uv,
  uniform,
  texture,
  dot,
  smoothstep,
  wgslFn,
  positionGeometry,
  positionWorld,
  normalWorldGeometry,
  cameraViewMatrix,
  cameraPosition,
} from 'three/tsl'

// Sample a scan on three planes. Weighting by the local slope avoids seams on
// the steep walls and eroded overhangs, including on instanced boulders.
export async function cliffs() {
  return Promise.all(
    ['color', 'normal', 'roughness', 'bark'].map(async (layer) => {
      const loader = new TextureLoader()
      const t =
        layer === 'bark'
          ? await surfaceMap('bark_brown_02', 'color')
          : await wallMap(loader, layer)
      t.wrapS = t.wrapT = RepeatWrapping
      if (layer === 'color' || layer === 'bark') t.colorSpace = SRGBColorSpace
      return t
    }),
  )
}
const stride =
  wgslFn(`fn stride(p:vec3f,t:f32,phase:f32,gait:f32,camel:f32,grade:vec2f)->vec3f {
 if(gait<0.){return p;}
 let hip=mix(.86,1.67,camel);
 let angle=t*mix(9.,3.1,camel)+phase;
 let axis=1.-2.*smoothstep(-.09,.09,p.x);
 let rear=1.-2.*smoothstep(-.16,.16,p.z);
 let timing=mix(axis*rear,-axis,camel);
 let reach=(1.-smoothstep(.63*hip,1.11*hip,p.y))*gait;
 let theta=sin(angle)*mix(.40,.26,camel)*timing*reach;
 let up=max(.0,cos(angle)*timing)*.106*reach*(1.-smoothstep(.13,hip*.54,p.y));
 let lift=sin(2.*angle)*.022*gait;
 let z=p.z+sin(theta)*(p.y-hip);
 let seat=dot(grade,vec2f(p.x,z))*(1.-smoothstep(.08,hip*1.1,p.y));
 return vec3f(p.x,p.y+up+lift+seat,z);
}`)
export function landscape(g, maps, scans) {
  const cache = new WeakMap(),
    seen = new WeakSet()
  const r = g.rig.renderer
  const time = uniform(0)
  const strideClock = (animal) =>
    uniform(0).onRenderUpdate(() => animal.timeUniform.value)
  const convert = (o, old) => {
    const a = o.geometry.attributes,
      key = old.customProgramCacheKey()
    const attr = (name) => attribute(name, 'float')
    if (old.isShaderMaterial) {
      if (o.isPoints) {
        o.visible = false
        return old
      }
      if (!a.aAlpha || !old.uniforms.uColor) return old
      const m = new MeshBasicNodeMaterial({
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
      })
      m.forceSinglePass = true
      m.colorNode = uniform(old.uniforms.uColor.value)
      m.opacityNode = attr('aAlpha').mul(0.65)
      return m
    }
    if (!old.isMeshBasicMaterial && !old.isMeshStandardMaterial) return old
    const surface = key.startsWith('shamal-surface-scan-v2-')
    const glow = old === g.convoys.glowMat
    if (old.userData.fieldSurface) {
      const field = nodeCopy(r.library, old)
      if (!field) return old
      return outcrop(field, old, g.terrain.sand)
    }
    if (!surface && !glow && !a.aAlpha && !a.aOpacity && !a.aPhase) return old
    const m = nodeCopy(r.library, old)
    if (!m) return old
    if (surface) {
      const kind = key.split('-').at(-1)
      const base = uniform(old.color)
      const p = positionWorld.mul(0.45)
      const n = normalWorldGeometry
      const axes = n.abs().pow(5)
      const w = axes.div(dot(axes, vec3(1)).max(0.0001))
      const triplanar = (map) =>
        texture(map, p.zy)
          .rgb.mul(w.x)
          .add(texture(map, p.xz).rgb.mul(w.y))
          .add(texture(map, p.xy).rgb.mul(w.z))
      if (kind === 'stone') {
        const chip = triplanar(scans[0])
        const strata = p.y.mul(2.6).add(p.x.mul(0.18)).add(chip.r.mul(2)).sin()
        const grain = dot(chip, vec3(0.31, 0.57, 0.12))
          .mul(2.3)
          .add(0.54)
        m.colorNode = base.mul(grain).mul(strata.mul(0.12).add(0.96))
        const slope = triplanar(scans[1]).rg.sub(0.5).mul(0.94)
        const relief = vec3(
          slope.x.mul(w.z.add(w.y)),
          slope.y.mul(w.x.add(w.z)),
          slope.x.mul(w.x).add(slope.y.mul(w.y)),
        )
        m.normalNode = cameraViewMatrix
          .mul(vec4(n.add(relief).normalize(), 0))
          .xyz.normalize()
        m.roughnessNode = triplanar(scans[2]).r.mul(0.34).add(0.6)
      } else if (kind === 'wood') {
        const timber = triplanar(scans[3])
        const value = dot(timber, vec3(0.38, 0.47, 0.15))
          .mul(3.3)
          .clamp(0.33, 1.43)
        const fibre = p.x.mul(47).add(p.z.mul(28)).add(timber.r.mul(8)).sin()
        m.colorNode = base.mul(value.add(fibre.mul(0.058)))
        m.roughnessNode = value.mul(-0.13).add(0.94)
      } else if (kind === 'metal') {
        const fleck = triplanar(scans[2]).r
        m.colorNode = base.mul(fleck.mul(0.6).add(0.52))
        m.roughnessNode = fleck.mul(0.39).add(0.29)
        m.metalness = 0.69
      } else if (kind === 'cloth') {
        const u = p.x.add(p.z).mul(3.9).add(p.y.mul(0.21))
        const edge = u.fract().sub(0.5).abs()
        const thread = smoothstep(0.394, 0.415, edge).mul(
          smoothstep(0.456, 0.475, edge).oneMinus(),
        )
        const weave = texture(maps[2], vec2(u, p.y).mul(5))[maps.pigment]
        const near = smoothstep(
          8,
          35,
          positionWorld.distance(cameraPosition),
        ).oneMinus()
        m.colorNode = base
          .mul(weave.mul(0.65).add(0.55))
          .mul(thread.mul(near).mul(0.36).oneMinus())
        m.roughness = 0.96
      } else {
        const t = texture(maps[2], vec2(p.x.add(p.z), p.y).mul(1.2))[maps.pigment]
        m.colorNode = base.mul(t.mul(0.31).add(0.813))
      }
    } else if (a.aPhase && a.aAlive) {
      const flap = attr('aPhase')
        .add(strideClock(g.birds).mul(7.5))
        .sin()
        .mul(attr('aAlive'))
      m.positionNode = positionGeometry.add(
        vec3(0, positionGeometry.x.abs().mul(0.62).mul(flap), 0),
      )
    } else if (a.aPhase && a.aGait) {
      const camel = key.startsWith('dromedary-')
      m.positionNode = stride(
        positionGeometry,
        strideClock(camel ? g.camels : g.wildlife),
        attr('aPhase'),
        attr('aGait'),
        camel ? 1 : 0,
        attribute('aGrade', 'vec2'),
      )
      const coat = texture(maps[2], positionGeometry.zy.mul(2))[maps.pigment]
      m.colorNode = uniform(old.color).mul(coat.mul(0.28).add(0.89))
    } else if (a.aOpacity) {
      const v = positionWorld.sub(cameraPosition).normalize()
      const face = dot(v, normalWorldGeometry).abs()
      const cloud = texture(
        maps[2],
        positionGeometry.xy.mul(1.7).add(time.mul(0.06)),
      )[maps.pigment]
      m.opacityNode = attr('aOpacity')
        .mul(smoothstep(0.03, 0.63, face))
        .mul(cloud.mul(0.71).add(0.6))
    } else if (a.aAlpha || glow) {
      const soft = uv()
        .sub(0.5)
        .length()
        .mul(2)
        .oneMinus()
        .max(0)
        .pow(glow ? 2.5 : 1.7)
      m.opacityNode = soft.mul(glow ? 0.9 : attr('aAlpha'))
      m.colorNode = uniform(old.color)
    }
    return m
  }
  function visit(obj) {
    if (seen.has(obj)) return
    seen.add(obj)
    // The unlit track ribbons and grain quads used to bypass the normal stage.
    // Provide their plane normals for the WebGPU shared vertex pipeline.
    const a = obj.geometry?.attributes
    if (
      obj.isMesh &&
      a?.position &&
      !a.normal &&
      (a.aStart || a.aAlpha || a.aOpacity)
    ) {
      const normals = new Float32Array(a.position.count * 3)
      for (let i = a.aStart ? 2 : 1; i < normals.length; i += 3) normals[i] = 1
      obj.geometry.setAttribute(
        'normal',
        new Float32BufferAttribute(normals, 3),
      )
    }
    if (
      obj.isMesh &&
      a?.position &&
      !a.normal &&
      !obj.geometry.isInstancedBufferGeometry
    )
      obj.geometry.computeVertexNormals()
    // Packed normals and vertex colours in the offline animal meshes have
    // 6- and 3-byte strides. GPUVertexBufferLayout requires multiples of 4.
    if (obj.geometry)
      for (const [key, attr] of Object.entries(obj.geometry.attributes)) {
        if (
          attr.isInterleavedBufferAttribute ||
          attr.itemSize !== 3 ||
          attr.array.BYTES_PER_ELEMENT === 4
        )
          continue
        const unpacked = new Float32BufferAttribute(
          new Float32Array(attr.count * 3),
          3,
        )
        for (let i = 0; i < attr.count; i++)
          unpacked.setXYZ(i, attr.getX(i), attr.getY(i), attr.getZ(i))
        obj.geometry.setAttribute(key, unpacked)
      }
    if (
      obj.isMesh &&
      obj.material &&
      !obj.material.isNodeMaterial &&
      !Array.isArray(obj.material)
    ) {
      const old = obj.material
      if (!cache.has(old)) cache.set(old, convert(obj, old))
      obj.material = cache.get(old)
    }
    if (!obj.isMesh || obj.children.length)
      obj.addEventListener('childadded', (event) => visit(event.child))
    for (const child of obj.children) visit(child)
  }
  visit(g.rig.scene)
  return () => {
    time.value = g.terrain.sand.uSandTime.value
  }
}
