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
// A continuous ring through each bend. Capping a cylinder at every
// fork exposed flat cut ends on the outside and gaps on the inside.
function ring(b, sides, point, first) {
  const offset = b.xyz.length / 3
  for (let j = 0; j < sides; j++) {
    point(j, (j * Math.PI * 2) / sides)
    if (first) continue
    const a = offset + j,
      c = offset + ((j + 1) % sides)
    b.join(a - sides, c - sides, c, a)
  }
}

function bole(b, f) {
  // Centrelines follow the lean of the tree. Long, irregular furrows
  // continue from the buried buttresses up to the first division.
  const trunk = [
    [0, -0.3, 0, 0.53],
    [0, 0.04, 0, 0.49],
    [0.045, 0.29, -0.025, 0.452],
    [0.06, 0.62, -0.017, 0.409],
    [-0.034, 1.04, 0.053, 0.382],
    [-0.019, 1.38, 0.087, 0.367],
    [0.1, 1.76, 0.045, 0.374],
    [0.163, 2.08, 0.012, 0.318],
    [0.177, 2.39, -0.108, 0.229],
    [0.32, 2.91, -0.285, 0.157],
    [0.31, 3.54, -0.4, 0.055],
  ]
  const sides = 32
  const soil = new Float32Array(sides)
  for (const [x, h, z, radius] of trunk) {
    const base = h < 0
    ring(
      b,
      sides,
      (j, a) => {
        const valley = j % 3 === 1
        const flare = (1 - Math.min(1, Math.max(0, h))) ** 3
        const cut = hash(513 + j)
        const t = a + 0.092 * Math.sin(h * 2 + a) + 0.083 * h
        const r =
          radius * (0.96 + 0.16 * cut - (valley ? 0.118 : 0)) +
          flare * (0.028 + 0.2 * Math.sin(a * 4 + 0.4) ** 4)
        const u = x + r * Math.cos(t),
          v = z - r * Math.sin(t)
        if (base) soil[j] = f.ground(u, v)
        const y = h + soil[j] * Math.max(0, 1 - Math.max(h, 0) / 1.38)
        b.v(
          f(u, y, v),
          valley ? 0x4c3729 : 0x76563e,
          (0.67 + 0.43 * cut) * (1 - 0.42 * flare) * (h > 1.38 ? 0.78 : 1),
        )
      },
      base,
    )
  }
}

// Sweep along a limb from the heart of the bole. The horizontal axis
// stays perpendicular to its bearing, even at a near-vertical fork.
function limb(b, f, angle, path, ink, sides) {
  const ax = -Math.sin(angle),
    az = Math.cos(angle)
  for (let i = 0; i < path.length; i++) {
    const [x, y, z, r] = path[i]
    const a = path[Math.max(0, i - 1)]
    const c = path[Math.min(i + 1, path.length - 1)]
    const dx = c[0] - a[0],
      dy = c[1] - a[1],
      dz = c[2] - a[2]
    const by = dz * ax - dx * az
    const length = Math.hypot(dy, by)
    ring(
      b,
      sides,
      (j, t) => {
        const ridge = hash(j + 23)
        const radius = r * (0.91 + ridge * 0.17)
        const u = radius * Math.cos(t),
          v = (radius * Math.sin(t)) / length
        b.v(
          f(x + ax * u + az * dy * v, y + by * v, z + az * u - ax * dy * v),
          ink,
          (0.7 + 0.33 * ridge) * (i ? 1 : 0.66),
        )
      },
      !i,
    )
  }
}

function ghaf({ wood: b, f, leaves, cast }) {
  const bark = [0x624738, 0x71533e, 0x805e48, 0x503b2d]
  bole(b, f)
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI - 0.8) / 4,
      c = Math.cos(a),
      s = -Math.sin(a)
    const r = 0.72 + 0.37 * hash(i * 12)
    limb(
      b,
      f,
      -a,
      [
        [c * 0.21, 0.55, s * 0.21, 0.131],
        [c * 0.48, f.ground(c * 0.48, s * 0.48) + 0.126, s * 0.48, 0.135],
        [c * r, f.ground(c * r, s * r) - 0.112, s * r, 0.046],
      ],
      bark[i % 4],
      6,
    )
  }
  for (let i = 0; i < 10; i++) {
    const a = i * 2.4,
      h = 1.46 + hash(i + 52) * 0.73
    const x = Math.cos(a) * (1.36 + hash(i + 84)),
      z = Math.sin(a) * (1.4 + hash(i + 34))
    const y = 3 + hash(i + 3) * 1.42
    limb(
      b,
      f,
      a,
      [
        [0.08, h, 0.03, 0.183],
        [0.287 * x, h + 0.31, 0.31 * z, 0.15],
        [0.51 * x, h + 0.52, 0.54 * z, 0.131],
        [x, y, z, 0.062],
      ],
      bark[i % 4],
      8,
    )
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
        b.rod(f(tx, ty, tz), f(...end), 0.017, bark[3], 3, 0.004)
        for (let l = 0; l < 5; l++) {
          const a = angle + l * 1.29 + 0.57 * hash(seed + k + 27 * l),
            r = hash(29 * k + seed + l)
          fan(
            leaves,
            f,
            ...end,
            a,
            0.44 + 0.31 * r,
            0.104 + 0.081 * r,
            0.22 * r + 0.024,
            0.21 + hash(seed + l + k * 37) * 0.46,
            [0x627144, 0x798455, 0x859266, 0x687a55, 0x646f46][l],
            2,
          )
        }
      }
    }
    cast(x, z, 1.26, y + 0.5, y - 0.58, 0.54, 1.08)
  }
  cast(0, 0, 0.58, 3, 0.0, 1, 0.23)
}
// The nine points of a folded spray already include all four corners.
// A second index range flattens just the subpixel folds. Preserve every
// spray, its lighting, and the silhouette without another mesh or draw.
export function ghafProfile(root, crown, bounds) {
  const geometry = crown.geometry
  // UVs are only 0, 1/2 or 1. Two normalized shorts keep the central
  // rib within 0.002 texels and pay for the second index range.
  const uv = geometry.attributes.uv.array
  const packed = new Uint16Array(uv.length)
  for (let j = 0; j < uv.length; j++) packed[j] = Math.round(uv[j] * 65535)
  geometry.setAttribute('uv', new T.BufferAttribute(packed, 2, true))
  const near = geometry.index.count
  const indices = new Uint16Array(near + near / 4)
  indices.set(geometry.index.array)
  let i = near
  for (let k = 0; k < geometry.attributes.position.count; k += 9) {
    indices[i++] = k
    indices[i++] = k + 6
    indices[i++] = k + 8
    indices[i++] = k
    indices[i++] = k + 8
    indices[i++] = k + 2
  }
  geometry.setIndex(new T.BufferAttribute(indices, 1))
  geometry.setDrawRange(0, near)
  root.chooseDetail = (eye, focal = 460) => {
    const edge = bounds.radius + Math.max(34, Math.min(130, focal * 0.15))
    const far =
      eye.distanceToSquared(bounds.center) >
      (edge + (geometry.drawRange.start ? 0 : 10)) ** 2
    geometry.setDrawRange(far ? near : 0, far ? near / 4 : near)
  }
}
export const plantations = { ghaf, oasis }
