import { skyline } from './skyline.js'
import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  Vector3,
} from 'three/webgpu'
const clamp = (x) => Math.max(0, Math.min(x, 1))
// An extra, very distant belt of dunes. The high view from a crest can see
// past several of the physics tiles. Use the same sun vector and airborne
// dust colour out here as on the driveable near faces.
export function sandSea(rig, low) {
  const n = low ? 432 : 672,
    rows = low ? 48 : 66
  const size = (rows + 1) * n
  const xyz = new Float32Array(size * 3),
    colors = new BufferAttribute(new Float32Array(size * 3), 3)
  const indices = [],
    peaks = new Float32Array(size),
    air = new Float32Array(size)
  const geo = new BufferGeometry()
  for (let i = 0; i <= rows; i++) {
    const q = i / rows
    const r = 922 + 1320 * q
    for (let j = 0; j < n; j++) {
      const k = i * n + j,
        a = (2 * Math.PI * j) / n
      const A = Math.sin(a),
        B = Math.cos(a)
      const across =
        Math.sin(a * 9 - q * 8 + 0.86 * Math.sin(a * 13)) +
        0.71 * Math.sin(a * 18 + q * 11)
      const folds =
        q * 17.4 +
        1.22 * Math.sin(a * 11 + q * 4.5) +
        0.51 * Math.sin(20 * a - q * 9) +
        0.3 * Math.sin(a * 38 + q * 5)
      const crest = 1 - Math.sqrt(0.014 + Math.sin(folds) ** 2)
      const ribs =
        Math.sin(a * 45 - q * 9 + 1.12 * across) +
        0.18 * Math.cos(a * 78 + q * 24)
      const rise = clamp(1 - q / 0.18)
      const peak =
        (crest - 0.45) * 69 +
        across * 18 +
        ribs * 3.5 +
        10 * Math.sin(a * 6 + q * 14)
      const y =
        -121 * (1 - q) ** 2.18 - 150 * rise * rise + 9 + peak * (1 - 0.4 * q)
      // The fully fogged outer terrain must meet the same air at the foot
      // of this belt. Vary extinction with the elevation of each crest so
      // distant shadowed bowls never cut a brown band into the haze.
      const height = clamp((y / r + 0.08) / 0.087)
      const edge = clamp((q - 0.12) / 0.27)
      air[k] = height * height * (3 - 2 * height) * edge * edge * (3 - 2 * edge)
      peaks[k] = peak
      xyz[3 * k] = r * A
      xyz[3 * k + 1] = y
      xyz[3 * k + 2] = r * B
      if (i === 0) continue
      const l = i * n + ((j + 1) % n)
      indices.push(k - n, k, l, l, l - n, k - n)
    }
  }
  geo.setAttribute('position', new BufferAttribute(xyz, 3))
  geo.setAttribute('color', colors)
  geo.setIndex(indices)
  geo.computeVertexNormals()
  skyline(geo, n, rows)
  const norm = geo.getAttribute('normal')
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
  let density = -1
  const lastSun = new Vector3()
  return (sun, eye, haze) => {
    sea.position.set(eye.x * 0.93, eye.y * 0.53, eye.z * 0.93)
    mat.color.copy(rig.fog.color)
    if (
      lastSun.distanceToSquared(sun) < 0.00038 &&
      Math.abs(haze - density) < 0.025
    )
      return
    lastSun.copy(sun)
    density = haze
    const high = clamp((sun.y - 0.12) * 1.3)
    for (let k = 0; k < size; k++) {
      const q = Math.floor(k / n) / rows
      const mu =
        norm.getX(k) * sun.x + norm.getZ(k) * sun.z + norm.getY(k) * sun.y
      // Overhead sunlight can leave very different inclines nearly
      // identical. Retain the shaded lee side of the scalloped slopes.
      const lit = clamp(0.17 + mu * (2.12 + 0.87 * high) - high * 1.72)
      const p = clamp(0.46 + peaks[k] * 0.0125)
      // Ease into the same air colour as the outermost active terrain
      // tile at grazing angles, without a line beneath the last crest.
      const amount =
        air[k] * (1.16 - 0.68 * q + 0.22 * high) * (1 - 0.78 * haze)
      const light = (0.73 - 0.11 * high) * lit + (0.27 + 0.11 * high) * p
      colors.setXYZ(
        k,
        1 + amount * (-0.78 + 1.21 * light),
        1 + amount * (-0.818 + 0.976 * light),
        1 + amount * (-0.715 + 0.611 * light),
      )
    }
    colors.needsUpdate = true
  }
}
