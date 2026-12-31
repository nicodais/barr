import { DataTexture, LinearFilter, RepeatWrapping } from 'three/webgpu'

// From the centre of the glazing, find two layers of the real skyline.
// The atlas is already available for contact shadows. Horizontal angles
// index a tiny strip, independent of the direction of the camera or car.
const radii = [
  6, 8, 10, 12, 15, 18, 21, 24, 28, 32, 36, 40, 44, 48, 54, 60, 66, 72, 80, 88,
  96, 106, 116, 128, 144, 164, 190, 222, 256, 302, 358, 402,
]
const split = 11
const byte = (x) => Math.max(0, Math.min(255, Math.round(x * 255)))
const pack = (slope) => byte(0.5 + (0.5 * slope) / Math.sqrt(1 + slope * slope))

export function windowView(columns = 192) {
  const bytes = new Uint8Array(columns * 4)
  const map = new DataTexture(bytes, columns, 1)
  map.minFilter = map.magFilter = LinearFilter
  map.wrapS = RepeatWrapping
  const dx = new Float32Array(columns),
    dz = new Float32Array(columns)
  for (let i = 0; i < columns; i++) {
    const a = ((i + 0.5) * 2 * Math.PI) / columns
    dx[i] = Math.sin(a)
    dz[i] = Math.cos(a)
    bytes.set([5, 120, 126, 121], 4 * i)
  }
  map.needsUpdate = true
  let plane,
    heights,
    n,
    grid,
    occlusion,
    version = 0
  let sx,
    sy,
    sz,
    sunY,
    sunX,
    sunZ,
    oldVersion = -1
  function bind(depth, width, step, area, mask) {
    heights = depth
    n = width
    grid = step
    plane = area
    occlusion = mask
    version++
  }
  // Intermediate ridges are occluded by the final horizon. Only evaluate
  // the slope normal and sun visibility of the two surviving samples.
  function illumination(a, u, v, fallback) {
    if (a < 0) return fallback
    const h = heights[a],
      right = heights[a + 1],
      down = heights[a + n],
      corner = heights[a + n + 1]
    const gx = (right - h) * (1 - v) + (corner - down) * v
    const gz = (down - h) * (1 - u) + (corner - right) * u
    const light =
      (sunY * grid - sunX * gx - sunZ * gz) /
      Math.sqrt(grid * grid + gx * gx + gz * gz)
    const shade = occlusion?.[a] || 0
    return 0.21 + 0.79 * Math.max(0, light) * (1 - (0.87 * shade) / 255)
  }
  function update(p, sun) {
    if (!heights) return false
    // Ignore sub-centimetre pose jitter while parked. Keep the effect
    // responsive to small elevation changes when the suspension moves.
    const move = (p.x - sx) ** 2 + (p.z - sz) ** 2
    if (
      oldVersion === version &&
      move < 0.25 &&
      Math.abs(p.y - sy) < 0.06 &&
      Math.abs(sun.y - sunY) + Math.abs(sun.x - sunX) + Math.abs(sun.z - sunZ) <
        0.008
    )
      return false
    sx = p.x
    sy = p.y
    sz = p.z
    oldVersion = version
    sunX = sun.x
    sunY = sun.y
    sunZ = sun.z
    const cx = (sx - plane.x) / grid - 0.5
    const cz = (sz - plane.y) / grid - 0.5
    const y = sy + 0.54
    let changed = false
    for (let col = 0; col < columns; col++) {
      const du = dx[col] / grid,
        dv = dz[col] / grid
      let front = -2,
        back = -0.08,
        near = -1,
        far = -1,
        nu = 0,
        nv = 0,
        fu = 0,
        fv = 0
      for (let j = 0; j < radii.length; j++) {
        const r = radii[j],
          x = cx + du * r,
          z = cz + dv * r
        if (x < 0 || z < 0 || x >= n - 1 || z >= n - 1) break
        const i = Math.floor(x),
          k = Math.floor(z),
          a = k * n + i
        const u = x - i,
          v = z - k
        const h = heights[a],
          right = heights[a + 1],
          down = heights[a + n],
          corner = heights[a + n + 1]
        if (h < -900 || right < -900 || down < -900 || corner < -900) continue
        const slope =
          (h +
            (right - h) * u +
            (down - h + (h - right - down + corner) * u) * v -
            y) /
          r
        if (slope <= (j < split ? front : back)) continue
        if (j < split) {
          front = slope
          near = a
          nu = u
          nv = v
        } else {
          back = slope
          far = a
          fu = u
          fv = v
        }
      }
      const i = 4 * col
      const f = pack(front),
        b = pack(back),
        nearLit = byte(illumination(near, nu, nv, 0.51)),
        farLit = byte(illumination(far, fu, fv, 0.42))
      if (
        !changed &&
        bytes[i] === f &&
        bytes[i + 1] === b &&
        bytes[i + 2] === nearLit &&
        bytes[i + 3] === farLit
      )
        continue
      changed = true
      bytes[i] = f
      bytes[i + 1] = b
      bytes[i + 2] = nearLit
      bytes[i + 3] = farLit
    }
    if (changed) map.needsUpdate = true
    return true
  }
  return { map, bind, update }
}

import { glsl } from './glsl.js'

export const reflectionSource = `fn pane(ray:vec3f,skyline:vec4f,key:vec3f,cloud:f32,edge:f32)->vec3f{
 let h=ray.y;
 let footprint=clamp(fwidth(h)*.61,.008,.066);
 let ground=skyline.x*2.-1.;
 let distant=skyline.y*2.-1.;
 let terrain=1.-smoothstep(ground-footprint,ground+footprint,h);
 let haze=1.-smoothstep(distant-1.7*footprint,distant+1.7*footprint,h);
 let lift=smoothstep(.0,.56,h);
 let high=smoothstep(.12,.64,key.y);
 let warm=mix(vec3f(.86,.523,.272),vec3f(.632,.68,.73),high);
 let sky=mix(warm,vec3f(.061,.144,.29),lift);
 let reflectedSun=max(0.,dot(ray,key));
 let gold=vec3f(.61,.346,.152)*pow(reflectedSun,11.);
 let cloudTop=mix(vec3f(.52,.415,.32),vec3f(.73,.78,.9),high);
 let shortFace=vec3f(.71,.311,.115)*(.143+.792*skyline.z);
 let backFace=mix(vec3f(.42,.24,.152)*(.25+skyline.w),warm,.39);
 let light=mix(mix(sky+cloud*cloudTop+gold,backFace,haze),shortFace,terrain);
 let day=smoothstep(-.095,.119,key.y);
 return light*(.142+.278*edge)*(.108+.892*day);
}`
const source = glsl(reflectionSource, [
  'warm',
  'sky',
  'gold',
  'cloudTop',
  'shortFace',
  'backFace',
  'light',
])

// Winding and the normal map have already been resolved in view space.
export function compatGlass(g) {
  const treated = new WeakSet()
  let view
  return () => {
    if (view === g.view) return
    view = g.view
    view.root.traverse((o) => {
      const m = o.material
      if (
        !o.isMesh ||
        !m?.isMeshPhysicalMaterial ||
        !m.transparent ||
        treated.has(m)
      )
        return
      treated.add(m)
      const previous = m.onBeforeCompile
      const prevKey = m.customProgramCacheKey()
      m.customProgramCacheKey = () => prevKey + '-dune-mirror'
      m.color.setRGB(0.009, 0.019, 0.023)
      m.roughness = 0.128
      m.clearcoatRoughness = 0.088
      m.envMapIntensity = 0.77
      m.metalness = 0.31
      m.onBeforeCompile = (shader, ...args) => {
        previous.call(m, shader, ...args)
        shader.uniforms.uMirror = { value: g.glass.map }
        shader.uniforms.uMirrorSun = { value: g.sunDir }
        shader.uniforms.uMirrorCloud = g.rig.sky.material.uniforms.uCirrus
        shader.fragmentShader =
          `
        uniform sampler2D uMirror,uMirrorCloud;
        uniform vec3 uMirrorSun;
        ${source}
        ` +
          shader.fragmentShader.replace(
            '#include <opaque_fragment>',
            `
         vec3 eyeDir=normalize(vViewPosition);
         vec3 bounceDir=inverseTransformDirection(reflect(-eyeDir,normal),viewMatrix);
         float angle=atan(bounceDir.x,bounceDir.z)/6.283185307;
         vec4 skyline=textureLod(uMirror,vec2(angle,.5),0.);
         float milk=textureLod(uMirrorCloud,vec2(fract(angle+.735)*.94,clamp(asin(clamp(bounceDir.y,0.,1.))*.85,0.,1.)),0.).r;
         float falloff=pow(clamp(1.-abs(dot(normal,eyeDir)),0.,1.),3.);
         outgoingLight+=pane(bounceDir,skyline,uMirrorSun,milk,falloff)*.956;
         diffuseColor.a=.883+.1*falloff;
         #include <opaque_fragment>`,
          )
      }
      m.needsUpdate = true
    })
  }
}
