import { stellar, discUv } from './night.js'
import { smallSky } from './launch-assets.js'
import { atmosphere, skylight, mountainColor } from './surfaces.js'
import {
  MeshBasicNodeMaterial,
  BackSide,
  DoubleSide,
  EquirectangularReflectionMapping,
  LinearFilter,
  DataTexture,
  DataUtils,
  RepeatWrapping,
  HalfFloatType,
} from 'three/webgpu'
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js'
import {
  wgslFn,
  Fn,
  If,
  mix,
  uniform,
  texture,
  attribute,
  vec2,
  vec3,
  positionWorld,
  cameraPosition,
  atan,
  asin,
  normalWorldGeometry,
} from 'three/tsl'

// The HDRI has a winter sun at u=.600 and a horizon halfway down.
// Limit the visible plate to its upper hemisphere. The original HDR texture
// still supplies prefiltered specular radiance in the engine.
export const skyPlate = new DataTexture(new Uint8Array(512 * 128 * 4), 512, 128)
skyPlate.minFilter = skyPlate.magFilter = LinearFilter
skyPlate.wrapS = RepeatWrapping
skyPlate.needsUpdate = true
export function readSky(map) {
  const { data, width, height } = map.image
  const dest = skyPlate.image.data
  const unpack = map.type === HalfFloatType ? DataUtils.fromHalfFloat : (x) => x
  for (let y = 0; y < 128; y++)
    for (let x = 0; x < 512; x++) {
      const a =
        4 *
        (Math.floor((y * height) / 256) * width + Math.floor((x * width) / 512))
      const b = (y * 512 + x) * 4
      for (let i = 0; i < 3; i++)
        dest[b + i] = Math.min(
          255,
          Math.round(63.75 * Math.log2(1 + Math.max(0, unpack(data[a + i])))),
        )
      dest[b + 3] = 255
    }
  skyPlate.needsUpdate = true
}
const radiance = wgslFn(skylight)
const sky = wgslFn(atmosphere)
const ridge = wgslFn(mountainColor)
// Both renderers prefilter a single linear radiance map. The visible sun
// already drives the directional light, so gently roll off the little
// solar disc in the scan before it becomes a second white glint in glass.
// Downsample before PMREM allocation on touch devices. Include neighbours
// in linear light and keep the half-float texture's row orientation.
export function conditionSky(image, compact) {
  const { data, width: w, height: h } = image
  const reduce = compact && w >= 1024
  const factor = reduce ? 2 : 1
  const result = reduce ? new Uint16Array(data.length / 4) : data
  const { fromHalfFloat: decode, toHalfFloat: pack } = DataUtils
  const white = pack(1)
  let k = 0
  for (let row = 0; row < h; row += factor) {
    for (let col = 0; col < w; col += factor) {
      const a = (row * w + col) * 4
      const b = a + w * 4
      let r = decode(data[a]),
        g = decode(data[a + 1]),
        blue = decode(data[a + 2])
      if (reduce) {
        r =
          0.25 *
          (r + decode(data[a + 4]) + decode(data[b]) + decode(data[b + 4]))
        g =
          0.25 *
          (g + decode(data[a + 5]) + decode(data[b + 1]) + decode(data[b + 5]))
        blue =
          0.25 *
          (blue +
            decode(data[a + 6]) +
            decode(data[b + 2]) +
            decode(data[b + 6]))
      }
      const peak = Math.max(r, g, blue)
      if (reduce || peak > 8 || row / h > 0.49) {
        const gain = peak > 8 ? (8 + Math.log1p(peak - 8) * 1.9) / peak : 1
        // Muted terracotta in the ground hemisphere of the reflection.
        const warm = Math.min(1, Math.max(0, (row / h - 0.49) * 18))
        result[k] = pack(r * gain * (1 + 0.19 * warm))
        result[k + 1] = pack(g * gain * (1 - 0.013 * warm))
        result[k + 2] = pack(blue * gain * (1 - 0.16 * warm))
        result[k + 3] = white
      }
      k += 4
    }
  }
  image.data = result
  image.width = w / factor
  image.height = h / factor
}
export async function reflection(compact) {
  let map = compact && (await smallSky(skyPlate))
  if (!map) {
    map = await new HDRLoader().loadAsync(
      window.shamalAsset('/textures/aarfontein_pan_1k.hdr'),
    )
    readSky(map)
    conditionSky(map.image, compact)
  }
  map.mapping = EquirectangularReflectionMapping
  map.minFilter = map.magFilter = LinearFilter
  return map
}
export function skyLight(g, env) {
  const { rig } = g,
    u = rig.sky.material.uniforms,
    d = rig.ridges.uniforms
  const sun = uniform(g.sunDir),
    ray = positionWorld.sub(cameraPosition).normalize()
  const haze = uniform(0.2),
    night = uniform(0),
    dust = uniform(1)
  const a = atan(ray.x, ray.z)
    .div(Math.PI * 2)
    .add(0.735)
    .fract()
  const b = asin(ray.y.clamp(0, 1)).mul(0.85).clamp()
  const cover = texture(u.uCirrus.value, vec2(a.mul(0.94), b)).level(0).r
  const seam = texture(u.uCirrus.value, vec2(a.mul(0.94).add(0.94), b)).level(
    0,
  ).r
  const density = mix(seam, cover, a.div(0.06).clamp())
  const mat = new MeshBasicNodeMaterial({
    side: BackSide,
    depthWrite: false,
    fog: false,
  })
  const atmosphereColor = sky(
    ray,
    sun,
    uniform(u.uSunColor.value),
    uniform(u.uZenith.value),
    uniform(rig.fog.color),
    density,
    haze,
    night,
  )
  const skyUV = vec2(
    atan(ray.z, ray.x)
      .sub(atan(sun.z, sun.x))
      .div(2 * Math.PI)
      .add(0.6),
    asin(ray.y.clamp(0, 1))
      .mul(-2 / Math.PI)
      .add(1)
      .min(0.972),
  )
  const daylight = radiance(
    atmosphereColor,
    texture(skyPlate, skyUV).rgb,
    sun,
    ray,
    night,
    haze,
  )
  const galaxy = (g.stars = texture(u.uGalaxy.value))
  const moonCoord = wgslFn(discUv),
    heavens = wgslFn(stellar)
  mat.colorNode = Fn(() => {
    const c = daylight.toVar()
    If(night.greaterThan(0.32), () => {
      const uv = ray.xz.mul(0.5).div(ray.y.max(0).add(1)).add(0.5)
      const stars = galaxy.sample(uv).rgb
      const albedo = galaxy.sample(moonCoord(ray, sun)).level(0).r
      c.assign(heavens(c, stars, albedo, ray, sun, night, density, haze))
    })
    return c
  })()
  rig.sky.mesh.material = mat
  const rock = new MeshBasicNodeMaterial({ side: DoubleSide, fog: false })
  const layers = attribute('aRidge', 'vec4')
  const detail = d.uRavines
    ? texture(d.uRavines.value, vec2(layers.w, layers.z)).rgb
    : vec3(0.5)
  rock.colorNode = ridge(
    ray,
    normalWorldGeometry,
    layers.xyz,
    detail,
    sun,
    uniform(rig.fog.color),
    dust,
  )
  rig.ridges.mesh.material = rock
  rig.scene.environment = env
  const evaluate = rig.update.bind(rig)
  rig.update = (time, dir, pos, eye) => {
    // Side light rakes the windward faces. The shadows and highlights follow this same sun.
    if (g.lap?.course.stageId === 0) {
      const a = time.azimuth + 0.84,
        b = time.elevation * 0.6
      dir.set(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b))
    }
    evaluate(time, dir, pos, eye)
    night.value = time.night
    haze.value = time.haze
    dust.value = d.uVisibility.value
    rig.sun.shadow.normalBias = 0.031
    rig.sun.shadow.bias = -0.00016
  }
}
