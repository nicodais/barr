import { oasis } from './date-garden.js'
import * as T from 'three/webgpu'
import { hash } from './expedition-art-mesh.js'

// Phototropic, folded sprays. One small cutout texture supplies the rachis
// and opposing leaflets. Mip levels integrate the gaps on a distant crown.
let leaf
export function leafMap() {
  if (leaf) return leaf
  const w = 128,
    h = 256,
    bytes = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const k = 4 * (x + w * y),
        u = ((x + 0.5) / w) * 2 - 1,
        v = (y + 0.5) / h
      const t = Math.abs(u),
        axis = v - 0.102 * t - 0.038 * t * t
      const reach =
        0.16 +
        0.77 * Math.sin(Math.PI * Math.max(0, Math.min(1, axis / 0.96))) ** 0.62
      const q = axis * 13 + (u < 0 ? 0.37 : 0)
      const open = axis > 0.01 && axis < 0.94 && t < reach
      const line = Math.abs(q - Math.round(q))
      const rib = t < 0.032 * (1.2 - v)
      const light = rib
        ? 253
        : 177 + 42 * hash(Math.floor(q + 0.5) + 21) + 20 * t + 13 * hash(k)
      bytes[k] = Math.min(255, light + 12 * t)
      bytes[k + 1] = light
      bytes[k + 2] = light * 0.89
      bytes[k + 3] =
        rib || (open && line < 0.405 - 0.32 * (t / reach) ** 2) ? 255 : 0
    }
  leaf = new T.DataTexture(bytes, w, h)
  leaf.generateMipmaps = true
  leaf.minFilter = T.LinearMipmapLinearFilter
  leaf.magFilter = T.LinearFilter
  leaf.needsUpdate = true
  return leaf
}

function fan(b, f, x, y, z, a, length, width, arc, fall, c, steps) {
  const dx = Math.cos(a),
    dz = Math.sin(a)
  for (let i = 0; i <= steps; i++) {
    const t = i / steps,
      swish = 0.08 * length * t * t
    const u = x + length * t * dx + swish * dz,
      v = z + length * t * dz - swish * dx
    const h = y + arc * t * (2 - t) - fall * t * t
    for (let j = -1; j <= 1; j++) {
      const offset = j * width
      const k = b.v(
        f(
          u - dz * offset,
          h - Math.abs(offset) * (0.21 + 0.2 * t),
          v + dx * offset,
        ),
        c,
        0.66 + 0.31 * t - 0.08 * j,
        (1 + j) * 0.5,
        t,
      )
      if (i && j > -1) b.join(k - 4, k - 1, k, k - 3)
    }
  }
}
function ghaf({ wood: b, f, leaves, cast }) {
  const bark = [0x684837, 0x765438, 0x835e46, 0x503b2d]
  // The first fork grows from a single, fluted bole. The low, asymmetric
  // canopy spreads almost horizontally, with hanging sprays at the tips.
  const trunk = [
    [0, -0.34, 0, 0.57],
    [0.13, 0.36, 0, 0.457],
    [-0.08, 1, 0.09, 0.36],
    [0.05, 1.7, 0.12, 0.33],
    [0.29, 2.27, -0.13, 0.24],
    [0.31, 3.54, -0.4, 0.075],
  ]
  for (let i = 0; i < 5; i++) {
    const a = trunk[i],
      n = trunk[i + 1]
    b.rod(f(...a), f(...n), a[3], bark[1], 11, n[3], true)
  }
  for (let i = 0; i < 10; i++) {
    const a = i * 2.4,
      c = Math.cos(a),
      s = Math.sin(a)
    const r = 0.55 + 0.41 * hash(i * 12)
    const p = f(c * r, f.ground(c * r, s * r) - 0.107, s * r)
    b.rod(p, f(c * 0.29, 0.376, s * 0.29), 0.05, bark[i % 4], 6, 0.139)
  }
  for (let i = 0; i < 10; i++) {
    const a = i * 2.4,
      h = 1.46 + hash(i + 52) * 0.73
    const x = Math.cos(a) * (1.36 + hash(i + 84)),
      z = Math.sin(a) * (1.4 + hash(i + 34))
    const y = 3 + hash(i + 3) * 1.42
    const elbow = f(x * 0.51, h + 0.52, z * 0.54)
    b.rod(f(0.08, h, 0.03), elbow, 0.185, bark[i % 4], 8, 0.129)
    b.rod(elbow, f(x, y, z), 0.132, bark[i % 4], 8, 0.065)
    for (let j = 0; j < 6; j++) {
      const seed = 349 * i + 7 * j + 10
      const s = a + (j % 2 ? 1 : -1) * (0.35 + 0.86 * hash(seed))
      const t0 = 0.15 + 0.167 * j,
        u = x * (0.51 + 0.49 * t0),
        v = z * (0.54 + 0.46 * t0),
        w = h + 0.52 + (y - h - 0.52) * (0.15 + 0.167 * j)
      const tip = [
        u + Math.cos(s) * (1 + 0.74 * hash(seed + 3)),
        w + 0.1 + 0.69 * hash(seed + 2),
        v + Math.sin(s) * (1 + 0.87 * hash(seed + 4)),
      ]
      b.rod(f(u, w, v), f(...tip), 0.065, bark[j % 4], 5, 0.009)
      for (let k = 0; k < 6; k++) {
        const t = 0.24 + 0.149 * k,
          angle = s + (k % 2 ? -0.8 : 0.8)
        const tx = u + (tip[0] - u) * t,
          ty = w + (tip[1] - w) * t,
          tz = v + (tip[2] - v) * t
        const end = [
          tx + 0.49 * Math.cos(angle),
          ty + 0.42 * hash(k + seed) - 0.08,
          tz + 0.49 * Math.sin(angle),
        ]
        b.rod(f(tx, ty, tz), f(...end), 0.017, bark[3], 4, 0.004)
        for (let l = 0; l < 5; l++) {
          const a = angle + l * 1.29,
            r = hash(29 * k + seed + l)
          fan(
            leaves,
            f,
            ...end,
            a,
            0.44 + 0.31 * r,
            0.104 + 0.081 * r,
            0.24 * r + 0.032,
            0.21 + hash(seed + l) * 0.34,
            [0x62723e, 0x78824a, 0x879457, 0x697e50, 0x657240][l],
            2,
          )
        }
      }
    }
    cast(x, z, 1.26, y + 0.5, y - 0.58, 0.54, 1.08)
  }
  cast(0, 0, 0.58, 3, 0.0, 1, 0.23)
}
export const plantations = { ghaf, oasis }
