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
    rows = 1 + 6 * dunes
  const size = (rows + 1) * n
  const xyz = new Float32Array(size * 3),
    colors = new BufferAttribute(new Float32Array(size * 3), 3)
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
      const height = ease(clamp((y / r + 0.089) / 0.1))
      const depth = clamp((r - 1080) / 1240)
      air[k] = height * (1.02 - 0.69 * depth)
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
    const bend = Math.sin(4 * a - 0.5) + 0.47 * Math.cos(9 * a)
    for (let d = 0; d < dunes; d++) {
      const q = (d + 1) / dunes
      const front = (8 + d) * a + bend + 2.14 * d
      const lobe = Math.sin(front + 0.55 * Math.sin(23 * a - 1.2 * d))
      const arm = Math.sin((21 - d) * a - 1.84 * d + 1.4 * lobe)
      const curl = Math.cos(31 * a - 2.83 * d + 1.62 * arm)
      const spur = Math.sin(26 * a + 2.15 * d + 1.51 * arm + curl)
      const horn = 1 - Math.sqrt(0.018 + spur * spur)
      const end = 1050 + 1230 * q + 34 * lobe + 23 * arm + 9 * curl
      const bed = -17 - 96 * (1 - q) ** 2.02 + 9 * lobe + 7 * arm
      const slip =
        0.5 + 0.118 * wind + 0.063 * lobe + 0.049 * arm - 0.088 * horn
      const ridge = r + (end - r) * slip
      // Wind-scoured saddles interrupt the ridge; neighbouring arms can
      // rise from the same hollow without marching at a constant height.
      const crest = Math.sin(6 * a + 2.84 * d + bend)
      const rise =
        39 + 13 * crest + 11 * lobe + 6 * arm + 6 * curl + 12 * (horn - 0.37)
      const top = Math.max(y, bed) + Math.max(6, rise)
      // Broad windward slope and a shorter, nearly straight slip face.
      const bow = 0.095 * wind + 0.044 * arm
      vertex(r + (ridge - r) * 0.4, y + (top - y) * (0.32 + bow), 0.24)
      vertex(
        ridge - (ridge - r) * 0.14,
        top - (top - y) * (0.13 - 0.41 * bow),
        0.83,
      )
      vertex(ridge, top, 1)
      vertex(
        ridge + (end - ridge) * 0.14,
        top - (top - bed) * (0.13 + 0.41 * bow),
        0.83,
      )
      vertex(end - (end - ridge) * 0.4, bed + (top - bed) * (0.32 - bow), 0.24)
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
  rig.ridges.mesh.material.depthWrite = false
  rig.ridges.mesh.renderOrder = -900
  sea.renderOrder = -800
  sea.frustumCulled = false
  rig.scene.add(sea)
  let density = -1,
    lastRegion
  const lastSun = new Vector3()
  return (sun, eye, haze) => {
    sea.position.set(eye.x * 0.93, eye.y * 0.53, eye.z * 0.93)
    mat.color.copy(rig.fog.color)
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
    const clarity = (1 - 0.77 * haze) * (1 + 0.17 * high)
    for (let k = 0; k < size; k++) {
      const i = k * 3
      const mu = norm[i] * sx + norm[i + 2] * sz + norm[i + 1] * sun.y
      const lit = ease(clamp(0.24 + mu * (1.68 + 1.69 * high) - high * 2.37))
      const amount = Math.min(0.95, air[k] * clarity)
      const light = (0.87 - 0.23 * high) * lit + (0.13 + 0.23 * high) * lift[k]
      colors.setXYZ(
        k,
        1 + amount * (-0.68 + 1.11 * light),
        1 + amount * (-0.747 + 0.895 * light),
        1 + amount * (-0.607 + 0.54 * light),
      )
    }
    colors.needsUpdate = true
  }
}
