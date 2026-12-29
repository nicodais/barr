import { skyline } from './skyline.js'
import { BufferGeometry, BufferAttribute } from 'three/webgpu'
import { mobile } from './performance.js'

const tau = Math.PI * 2
const crags = {
  liwa: 0.09,
  sunbowl: 0.43,
  switchback: 0.94,
  badayer: 0.65,
  lahbab: 0.55,
  fossilrock: 1,
}
const rough = (x) => 1 - Math.sqrt(0.0028 + Math.sin(x) ** 2)

// Separate foothills, escarpment and continental divide. They share a
// regional fault direction, but each has its own spurs and erosion pattern.
// Render far to near. These mountains must not occlude the outer sand sea.
export function massif(region) {
  const relief = crags[region] ?? 0.48
  const n = mobile ? 792 : 1088,
    rows = mobile ? 9 : 14,
    span = n + 1
  const total = span * rows * 3
  const pos = new Float32Array(total * 3),
    data = new Float32Array(total * 4)
  const idx = new Uint16Array(n * (rows - 1) * 3 * 6)
  const seed = 2 + relief * 14.68
  let count = 0
  for (let layer = 2; layer >= 0; layer--) {
    const phase = seed - layer * 1.58
    const h = [58, 92, 119][layer] * (0.79 + 0.76 * relief)
    const rock = Math.min(1, relief * (0.55 + 0.32 * layer))
    for (let j = 0; j <= n; j++) {
      const a = (j / n) * tau
      const c = Math.cos(a),
        s = Math.sin(a)
      const x =
        1 +
        0.15 * Math.sin(3 * a + seed) +
        0.22 * Math.cos(5 * a + phase) +
        0.19 * Math.sin(8 * a + 1.68 * phase)
      const wave =
        0.21 * Math.sin(12 * a + phase) +
        0.12 * Math.cos(a * 19 + seed + 3.8 * layer)
      const mass =
        x +
        wave +
        0.107 * Math.sin(29 * a + phase) +
        0.051 * Math.cos(47 * a - phase)
      const tilt = 0.016 * Math.sin(a * 13) + 0.021 * Math.cos(a * 9 + seed)
      for (let i = 0; i < rows; i++) {
        const u = i / (rows - 1)
        const k = (2 - layer) * span * rows + j * rows + i
        const b = a + tilt * (1 - u) + 0.006 * Math.sin(14 * a + 3 * u + phase)
        const bone =
          rough(13 * b + phase) +
          0.51 * rough(32 * b + 2 * seed) +
          0.25 * rough(61 * b - phase)
        const channel =
          rough(59 * b - 2.3 * u + phase) +
          0.42 * rough(122 * b + phase + 0.61 * u) +
          0.23 * rough(216 * b + seed)
        const broken =
          0.06 * Math.sin(118 * b + phase - 3 * u) +
          0.02 * Math.cos(142 * b - 2 * u)
        const rockLip =
          (rough(83 * b + 0.4 * seed) - 0.39) * 0.113 +
          (rough(159 * b + phase) - 0.36) * 0.057
        const roughness =
          0.18 * (bone - 0.68) +
          0.11 * (channel - 0.63) +
          0.25 * broken +
          rockLip
        const saddle = 0.13 * Math.cos(4 * a + phase + 0.91 * u)
        const depth = (1 - u) ** 1.2
        const y =
          h *
            (mass + saddle + roughness * (0.085 + 0.915 * rock)) *
            (1 - depth) -
          (83 + layer * 41) * (1 - u) ** 2
        const d = 1340 + 355 * layer + u * 288 + 57 * wave + 9 * channel
        pos[3 * k] = d * s
        pos[3 * k + 1] = y
        pos[3 * k + 2] = d * c
        // Duplicate the first column at the seam so wrapped mip gradients
        // stay small. Each layer reveals a different cut through the rock.
        data[4 * k] = layer
        data[4 * k + 1] = rock
        data[4 * k + 2] = u
        data[4 * k + 3] =
          (j / n) * (layer + 3) +
          0.38 * layer +
          0.008 * (bone - 1) * (0.7 - u) +
          0.012 * wave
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
  for (let layer = 0; layer < 3; layer++)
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
  skyline(g, n, 3)
  return g
}
