import { skyline } from './skyline.js'
import { BufferGeometry, BufferAttribute } from 'three/webgpu'
import { mobile } from './performance.js'

const tau = Math.PI * 2
// Scale, bearing of the high ground, seed. Leave long open views out
// from the western piedmont. The Liwa basin has no enclosing rock wall.
const ranges = {
  fossilrock: [1, 0.78, 7],
  switchback: [0.91, 2.47, 19],
  badayer: [0.74, 1.72, 31],
  lahbab: [0.62, 1.46, 47],
  sunbowl: [0, 0, 59],
  liwa: [0, 0, 73],
}
function height(x, key) {
  let h = Math.imul(x + key * 3719, 0x5bd1e995)
  h = Math.imul(h ^ (h >>> 13), 0x85ebca6b)
  return (h ^ (h >>> 16)) / 2147483648
}
// A periodic profile with independent strata. The last column samples the
// first knot even when a gully crosses north. No random state or texture.
function profile(t, frequency, key) {
  const x = (t - Math.floor(t)) * frequency
  const i = Math.floor(x)
  const a = height(i, key)
  return a + (height((i + 1) % frequency, key) - a) * (x - i)
}
const clamp = (t) => Math.max(0, Math.min(1, t))
const smooth = (t) => t * t * (3 - 2 * t)

// Fewer vertices down the buried apron, more along the visible crest.
// Submit far to near. Each layer has its own erosion and shadow detail.
export function massif(region) {
  const [scale, bearing, seed] = ranges[region] ?? [0.55, 1.57, 89]
  const sand = scale === 0
  const layers = sand ? 2 : 3
  const n = sand ? 648 : mobile ? 1224 : 1584,
    rows = sand ? 4 : mobile ? 6 : 10,
    span = n + 1
  const total = span * rows * layers
  const pos = new Float32Array(total * 3),
    data = new Float32Array(total * 4)
  const idx = new Uint16Array(n * (rows - 1) * layers * 6)
  let count = 0
  for (let row = 0; row < layers; row++) {
    const layer = 2 - row
    const phase = seed + 17 * layer
    const h = [69, 116, 171][layer] * scale
    for (let j = 0; j <= n; j++) {
      const t = (j % n) / n,
        a = t * tau
      const c = Math.cos(a),
        s = Math.sin(a)
      const sweep = Math.sin(4 * a + phase) + 0.52 * Math.sin(9 * a + seed)
      const distantDune =
        54 +
        13 * sweep +
        14 * Math.cos(11 * a - phase + sweep) +
        6 * Math.sin(23 * a + 2 * sweep + phase)
      const exposure = smooth(
        clamp(0.54 + 0.53 * Math.cos(a - bearing) + 0.16 * sweep),
      )
      const rock = sand ? 0 : (0.49 + 0.51 * exposure) * (0.59 + 0.2 * layer)
      const pitch = t + 0.006 * sweep
      const bench = profile(pitch, 13, phase)
      // Beds dip together. Remove material along joints at several scales
      // so a steep bluff can break into a series of sloping shoulders.
      const ledge = smooth(clamp(0.56 + 1.42 * bench))
      const slab = 0.35 * ledge + 0.275 * profile(pitch, 27, phase + 1)
      const step =
        0.205 * profile(pitch, 63, phase + 2) +
        0.14 * profile(pitch, 141, phase + 3) +
        0.087 * profile(pitch, 287, phase + 4) +
        0.059 * profile(t, 521, phase + 5)
      const backbone =
        0.74 +
        0.23 * Math.sin(5 * a + phase + 0.7 * sweep) +
        0.23 * profile(t, 8, seed) +
        0.082 * sweep
      const summit = sand
        ? distantDune * (0.63 + 0.28 * (layer - 1))
        : (0.24 + 0.76 * exposure) *
            h *
            Math.max(0.19, backbone + slab + step) +
          14
      // Ridges dip into the gravel fan at different grades. Let channels
      // fan out below the headwall instead of stretching vertical grooves.
      const dip = 0.28 * Math.cos(10 * a - phase)
      const fault = Math.sin(21 * a + phase) + 0.5 * Math.cos(35 * a + seed)
      const fall = (0.005 * sweep + 0.003 * fault) * rock
      for (let i = 0; i < rows; i++) {
        const u = i / (rows - 1)
        const k = row * span * rows + j * rows + i
        const runoff = pitch + (1 - u) * fall
        const gully =
          Math.abs(profile(runoff, 78, phase + 6)) +
          0.38 * Math.abs(profile(runoff, 179, phase + 7))
        const toe = (1 - u) ** 2
        const spur = rock * (gully - 0.46)
        const y =
          summit *
            u *
            (1 + (1 - u) * (dip + 0.42 * spur + 0.17 * rock * fault)) -
          (81 + layer * 36) * toe
        const d =
          1340 +
          355 * layer +
          314 * u +
          36 * sweep -
          57 * spur -
          38 * ledge * rock
        pos[3 * k] = d * s
        pos[3 * k + 1] = y
        pos[3 * k + 2] = d * c
        data[4 * k] = layer
        data[4 * k + 1] = rock
        data[4 * k + 2] = u
        // The seam duplicates position and normal, but not U. This keeps
        // mipmap gradients continuous in the repeating ravine texture.
        data[4 * k + 3] =
          (j / n) * (layer + 4) +
          0.38 * layer +
          0.011 * sweep +
          0.009 * spur * (1 - u)
        if (!i || j === n) continue
        const l = k + rows
        idx[count++] = k - 1
        idx[count++] = k
        idx[count++] = l
        idx[count++] = l
        idx[count++] = l - 1
        idx[count++] = k - 1
      }
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(pos, 3))
  g.setAttribute('aRidge', new BufferAttribute(data, 4))
  g.setIndex(new BufferAttribute(idx, 1))
  g.computeVertexNormals()
  const normal = g.getAttribute('normal')
  for (let layer = 0; layer < layers; layer++)
    for (let i = 0; i < rows; i++) {
      const a = layer * span * rows + i,
        b = a + n * rows
      const x = normal.getX(a) + normal.getX(b),
        y = normal.getY(a) + normal.getY(b),
        z = normal.getZ(a) + normal.getZ(b)
      const len = Math.hypot(x, y, z) || 1
      normal.setXYZ(a, x / len, y / len, z / len)
      normal.setXYZ(b, x / len, y / len, z / len)
    }
  g.computeBoundingSphere()
  skyline(g, n, layers)
  return g
}
