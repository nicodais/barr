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
export function sandSea(rig, low) {
  const n = low ? 432 : mobile ? 576 : 792
  const dunes = low ? 5 : 6,
    rows = 1 + 5 * dunes
  const size = (rows + 1) * n
  const xyz = new Float32Array(size * 3),
    colors = new BufferAttribute(new Uint8Array(size * 4).fill(255), 4, true)
  const indices = new Uint16Array(n * rows * 6),
    lift = new Float32Array(size),
    air = new Float32Array(size)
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
      lift[k] = peak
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
    vertex(905, -220, 0)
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
  rig.ridges.mesh.renderOrder = -900
  sea.renderOrder = -800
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
    const clarity = (1 - 0.77 * haze) * (1 + 0.15 * high)
    const offset = 0.23 - 1.48 * high
    const contrast = 1.62 + 0.66 * high
    for (let k = 0; k < size; k++) {
      const i = k * 3
      const mu = norm[i] * sx + norm[i + 2] * sz + norm[i + 1] * sun.y
      const lit = ease(clamp(offset + mu * contrast))
      const amount = Math.min(0.95, air[k] * clarity)
      const light = (0.83 - 0.29 * high) * lit + (0.17 + 0.29 * high) * lift[k]
      const c = k * 4
      colors.array[c] = 0.5 + white * (1 + amount * (-0.67 + 1.18 * light))
      colors.array[c + 1] = 0.5 + white * (1 + amount * (-0.79 + 0.93 * light))
      colors.array[c + 2] = 0.5 + white * (1 + amount * (-0.7 + 0.56 * light))
    }
    colors.needsUpdate = true
  }
}
