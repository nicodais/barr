import { skyline } from './skyline.js'
import { mobile } from './performance.js'
import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  Vector3,
} from 'three/webgpu'
const clamp = (x) => Math.max(0, Math.min(x, 1))
const ease = (t) => t * t * (3 - 2 * t)
const tau = 2 * Math.PI
// Leave room for highlights above fog white in a normalized RGBA8 buffer.
const white = 170
// Round the join between competing faces over a few metres. Hard minima
// cause sudden sharp changes in the reflected light along a shoulder.
const saddle = (a, b) =>
  Math.min(a, b) - Math.max(0, 12 - Math.abs(a - b)) ** 2 / 48
const overlap = 0.75
const innerRadius = 905
const winds = {
  liwa: 0,
  sunbowl: 0.65,
  badayer: -1.05,
  lahbab: 1.72,
  fossilrock: 2.42,
  switchback: -0.73,
}

// Place vertices along the actual crest and its two shoulders. A regular
// polar grid slices across a curving crest at a different height on each
// spoke, making a sawtooth silhouette even with twice as many triangles.
export function sandSea(rig, low, phone = mobile) {
  const n = low ? 432 : phone ? 576 : 792
  const dunes = low ? 5 : 6,
    rows = 1 + 5 * dunes
  const size = (rows + 1) * n
  const xyz = new Float32Array(size * 3),
    colors = new BufferAttribute(new Uint8Array(size * 4).fill(255), 4, true)
  const indices = new Uint16Array(n * rows * 6),
    lift = new Float32Array(rows + 1),
    radius = new Float32Array(rows + 1),
    air = new Float32Array(size),
    shelter = new Uint8Array(size * 2),
    radial = new Float32Array(n)
  const geo = new BufferGeometry()
  for (let j = 0; j < n; j++) {
    const a = (tau * j) / n
    const A = Math.sin(a),
      B = Math.cos(a)
    let i = 0
    const vertex = (r, y, peak) => {
      const k = i * n + j
      xyz[3 * k] = r * A
      xyz[3 * k + 1] = y
      xyz[3 * k + 2] = r * B
      lift[i] = peak
      radius[i] = r
      // Meet the fully fogged outside tiles at the foot of the belt.
      const height = ease(clamp((y / r + 0.099) / 0.083))
      const depth = clamp((r - 1080) / 1240)
      air[k] = height * (1.08 - 0.79 * depth)
      if (i++ === 0) return
      const l = k + (j === n - 1 ? 1 - n : 1)
      const b = (k - n) * 6
      indices[b] = k - n
      indices[b + 1] = k
      indices[b + 2] = l
      indices[b + 3] = l
      indices[b + 4] = l - n
      indices[b + 5] = k - n
    }
    vertex(innerRadius, -220, 0)
    let r = 1050,
      y = -111
    vertex(r, y, 0)
    // A common prevailing wind pulls the tips forward. Adjacent ridges
    // share a basin but vary independently in width and height.
    const wind = Math.cos(a - 0.83)
    const bend = Math.sin(4 * a - 0.5) + 0.38 * Math.cos(9 * a)
    const drift = 26 * Math.cos(5 * a + 0.7) + 17 * Math.sin(9 * a - 0.8)
    for (let d = 0; d < dunes; d++) {
      const q = (d + 1) / dunes
      // Offset the trough and crest phases. Nesting high-frequency
      // waves here pinches the flanks into vertical stripes at noon.
      const broad = Math.cos(6 * a + 2.12 * d + bend)
      const front = (10 + 2 * d) * a - 2.63 * d + 1.43 * bend
      const arm = Math.sin(front)
      const lobe = Math.cos((18 + 2 * d) * a + 1.79 * d + bend + 0.72 * arm)
      const curl = Math.sin(
        (31 + 2 * d) * a - 1.54 * d + 2 * bend + 0.71 * lobe,
      )
      const end = 1050 + 1230 * q + drift + 31 * arm + 12 * lobe
      const bed = -20 - 91 * (1 - q) ** 2 + 7 * arm + 6 * broad
      const slip = 0.51 + 0.087 * wind + 0.105 * Math.cos(front) - 0.065 * lobe
      const ridge = r + (end - r) * slip
      const rise = 38 + 16 * broad + 10 * arm + 13 * lobe + 6 * curl
      // Keep the steep side close to the angle of repose. A narrow
      // basin supports a lower peak with its own wind-swept saddle.
      const top = saddle(
        bed + Math.max(5, rise),
        saddle(y + 0.67 * (ridge - r), bed + 0.65 * (end - ridge)),
      )
      const bow = 0.054 * wind + 0.022 * arm
      vertex(r + (ridge - r) * 0.43, y + (top - y) * (0.4 + bow), 0.29)
      vertex(
        ridge - (ridge - r) * 0.1,
        top - (top - y) * (0.08 - 0.28 * bow),
        0.88,
      )
      vertex(ridge, top, 1)
      vertex(
        ridge + (end - ridge) * 0.12,
        top - (top - bed) * (0.1 + 0.28 * bow),
        0.86,
      )
      vertex(end, bed, 0)
      r = end
      y = bed
    }
    // Bake the steepest line of sight to a crest on either side of
    // each face. The angles vary along the ridge, so wind gaps admit
    // low sunlight before the rest of a basin emerges from shadow.
    for (let row = 1; row <= rows; row++) {
      const k = row * n + j
      const base = xyz[3 * k + 1]
      let inward = 0,
        outward = 0
      for (let crest = 4; crest <= rows; crest += 5) {
        const rise = xyz[3 * (crest * n + j) + 1] - base
        if (rise <= 0) continue
        const run = radius[crest] - radius[row]
        if (run < 0) inward = Math.max(inward, -rise / run)
        else outward = Math.max(outward, rise / run)
      }
      shelter[2 * k] = Math.round(255 * clamp(inward))
      shelter[2 * k + 1] = Math.round(255 * clamp(outward))
    }
  }
  geo.setAttribute('position', new BufferAttribute(xyz, 3))
  geo.setAttribute('color', colors)
  geo.setIndex(new BufferAttribute(indices, 1))
  geo.computeVertexNormals()
  const norm = geo.getAttribute('normal').array
  // Share the lighting gradients with WebGPU's vertex pipeline. It
  // would otherwise regenerate a second set in the landscape pass.
  // The unlit WebGL material only needs the resulting colours.
  if (!rig.renderer?.isWebGPURenderer) geo.deleteAttribute('normal')
  skyline(geo, n, rows)
  const mat = new MeshBasicMaterial({
    side: DoubleSide,
    vertexColors: true,
    fog: false,
  })
  const sea = new Mesh(geo, mat)
  sea.name = 'Erg'
  sea.scale.setScalar(overlap)
  rig.ridges.mesh.material.depthWrite = false
  // The sky and ridges do not write depth. Draw the entire panorama in
  // its original back-to-front order after solid sand and vehicles so
  // hidden sky fragments can fail the depth test before shading. Three
  // still renders the transparent spray and dust over the finished sky.
  const late = phone && rig.renderer?.isWebGLRenderer
  if (late) rig.sky.mesh.renderOrder = 1000
  rig.ridges.mesh.renderOrder = late ? 1001 : -900
  sea.renderOrder = late ? 1002 : -800
  sea.frustumCulled = false
  rig.scene.add(sea)
  let density = -1,
    lastRegion
  const lastSun = new Vector3()
  return (sun, eye, haze) => {
    // Scale around the eye, preserving the apparent heights and the
    // silhouette. The first slope now hides the clipped outer tile ends
    // in the haze. Even on long drives its foot stays at least 720 m out.
    const parallax = Math.min(
      0.07 * overlap,
      (1050 * overlap - 720) / Math.max(1, Math.hypot(eye.x, eye.z)),
    )
    sea.position.set(
      eye.x * (1 - parallax),
      eye.y * (1 - 0.47 * overlap),
      eye.z * (1 - parallax),
    )
    mat.color.copy(rig.fog.color).multiplyScalar(255 / white)
    const region = rig.ridges.region
    if (
      region === lastRegion &&
      lastSun.distanceToSquared(sun) < 0.00038 &&
      Math.abs(haze - density) < 0.025
    )
      return
    lastRegion = region
    lastSun.copy(sun)
    density = haze
    const angle = (sea.rotation.y = winds[region] ?? 0)
    const sx = sun.x * Math.cos(angle) - sun.z * Math.sin(angle)
    const sz = sun.x * Math.sin(angle) + sun.z * Math.cos(angle)
    const high = clamp((sun.y - 0.12) * 1.3)
    const clarity = (1 - 0.77 * haze) * (1.08 + 0.13 * high)
    const offset = 0.23 - 1.48 * high
    const contrast = 1.62 + 0.66 * high
    // Only the radial component crosses a neighbouring crest. At high
    // noon the sun clears even the steepest shoulder.
    const strength = 0.72 * ease(clamp((sun.y + 0.07) * 10))
    const lowSun = sun.y < 0.68 && strength > 0
    if (lowSun) {
      for (let j = 0; j < n; j++)
        radial[j] =
          (sx * xyz[3 * j] + sz * xyz[3 * j + 2]) / (innerRadius * 255)
    }
    for (let row = 0; row <= rows; row++) {
      const sky = (0.17 + 0.29 * high) * lift[row]
      for (let j = 0; j < n; j++) {
        const k = row * n + j,
          i = k * 3
        const mu = norm[i] * sx + norm[i + 2] * sz + norm[i + 1] * sun.y
        let lit = ease(clamp(offset + mu * contrast))
        if (lowSun) {
          const ray = radial[j]
          const slope = Math.abs(ray) * shelter[2 * k + (ray > 0 ? 1 : 0)]
          const blocked = ease(clamp((slope - sun.y + 0.045) * 6))
          lit *= 1 - strength * blocked
        }
        const amount = Math.min(0.97, air[k] * clarity)
        const light = (0.83 - 0.29 * high) * lit + sky
        const c = k * 4
        colors.array[c] = 0.5 + white * (1 + amount * (-0.76 + 1.16 * light))
        colors.array[c + 1] =
          0.5 + white * (1 + amount * (-0.86 + 0.94 * light))
        colors.array[c + 2] =
          0.5 + white * (1 + amount * (-0.76 + 0.56 * light))
      }
    }
    colors.needsUpdate = true
  }
}
