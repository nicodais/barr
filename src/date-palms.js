import {
  DataTexture,
  DoubleSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
} from 'three/webgpu'
import { Batch, hash, clamp, tau } from './expedition-art-mesh.js'
import { basinX, basinZ, irrigated } from './garden-layout.js'

// The two orchards share a small set of linear-colour, mipmapped surfaces.
// Build once, including on the standalone path with no texture requests.
function tile(w, h, paint) {
  const pixels = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const k = x + w * y
      const [r, g, b, a = 255] = paint(
        (x + 0.5) / w,
        (y + 0.5) / h,
        hash(k + 115),
      )
      pixels.set([r, g, b, a], 4 * k)
    }
  const texture = new DataTexture(new Uint8Array(pixels.buffer), w, h)
  texture.generateMipmaps = true
  texture.minFilter = LinearMipmapLinearFilter
  texture.magFilter = LinearFilter
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.needsUpdate = true
  return texture
}

let bark, fruit, foliage
const fract = (v) => v - Math.floor(v)

// Staggered, weathered bases left when the older fronds are pruned.
// Warp each course around the fibrous stem so it never reads as a stack
// of pots. Eight rows per repeat, continuous at both ends.
function scars(u, v, grain) {
  const y =
    8 * v + 0.055 * Math.sin(3 * tau * u) + 0.03 * Math.sin(11 * tau * u)
  const row = Math.floor(y)
  const x = 9 * u + row * 0.5 + 0.05 * Math.sin(3 * tau * v)
  const t = fract(y)
  const w = Math.abs(2 * fract(x) - 1)
  const wrapped = (row + 8) % 8
  const index = 13 * wrapped + ((Math.floor(x) + 9 + (wrapped - row) * 0.5) % 9)
  const fibre = fract(
    84 * u + 0.34 * Math.sin(tau * 4 * v) + 0.16 * Math.sin(17 * u * tau),
  )
  const edge =
    t - (0.35 + 0.25 * hash(index + 11)) * w ** 1.4 + 0.105 * (grain - 0.5)
  const rim = clamp(1 - Math.abs(edge - 0.1) * 5, 0, 1)
  const face = edge < 0 ? 0.38 + 0.25 * t : 0.64 + 0.24 * rim - 0.22 * edge
  const value =
    255 * face * (0.68 + 0.28 * hash(index) + 0.44 * grain - 0.25 * fibre)
  return [value * 1.06, value, value * (0.89 + 0.12 * t)]
}

function dates(u, v, grain) {
  const row = Math.floor(v * 7)
  const col = u * 10 + 0.5 * row
  const seed = (Math.floor(col) % 10) + row * 11
  const a = (fract(col) - 0.5) * 2,
    b = (fract(v * 7) - 0.5) * 2
  const d = a * a + b * b
  const value =
    (1 - clamp(0.56 * d - 0.09, 0, 0.82)) *
    (0.58 + 0.4 * hash(seed) + 0.12 * grain)
  const gloss = 65 * Math.max(0, 1 - 7 * ((a + 0.25) ** 2 + (b - 0.4) ** 2))
  return [
    255 * value + gloss,
    (101 + 122 * hash(seed + 45)) * value + gloss,
    76 * value + gloss,
  ]
}

// Long narrow pinnae sweep out from a pale central rib. Their widths
// integrate to above the alpha cutoff down the centre at distance.
function pinnae(u, v, grain) {
  const t = Math.abs(u * 2 - 1)
  const stem = t < 0.055 * (1 - 0.81 * v)
  const y = v - 0.155 * t - 0.049 * t * t
  const q = y * 23 + (u < 0.5 ? 0.35 : 0)
  const row = Math.floor(q + 0.5)
  const seed = row + (u < 0.5 ? 121 : 16)
  const length =
    (0.19 + 0.84 * Math.sin(Math.PI * clamp(y / 0.916, 0, 1)) ** 0.58) *
    (0.73 + 0.32 * hash(seed))
  const tip = t / length
  const line = Math.abs(q - row + 0.25 * tip * (hash(seed + 37) - 0.5))
  const width = 0.348 - 0.2 * tip ** 1.5
  const visible = y > 0.046 && y < 0.92 && tip < 1 && line < width
  const light = stem
    ? 252
    : 157 + 41 * hash(seed + 4) + 27 * t + 14 * grain + 21 * line
  return [light + 10 * t, light, light * 0.91, stem || visible ? 255 : 0]
}

function trunk(b, f, tree, base, i, seams) {
  const { h, x, z, lean } = tree
  const center = (t) => [
    x + h * lean * t * t,
    base + t * h,
    z + 0.16 * Math.sin(t * 3.1 + i) * t,
  ]
  const sides = 11
  // Adjacent courses share the whole ring. The UV seam has exactly
  // coincident endpoints, including on a leaning trunk.
  for (const height of [
    -0.38,
    0.04,
    0.26,
    0.54,
    ...[0.13, 0.24, 0.42, 0.62, 0.79, 0.91, 0.96, 1].map((t) => t * h),
  ]) {
    const t = Math.max(0, height / h)
    const [u, , w] = center(t)
    const radius = 0.241 + 0.133 * Math.exp((-6 * height) / h) + 0.067 * t ** 8
    const first = b.xyz.length / 3
    seams.push([first, first + sides])
    for (let j = 0; j <= sides; j++) {
      const a = i + 0.16 * t + (tau * (j % sides)) / sides
      const r = radius * (0.945 + 0.087 * hash(i * 18 + (j % sides)))
      const shade =
        (0.41 + 0.54 * clamp(height * 1.65, 0, 1)) * (1 - 0.48 * t ** 7)
      const k = b.v(
        f(u + r * Math.sin(a), base + height, w + r * Math.cos(a)),
        [0x907259, 0x9e7d5f, 0x886b50, 0x997c59][i % 4],
        shade,
        j / sides,
        height * 1.03 + 0.13 * i,
      )
      if (j && height > 0) b.join(k - sides - 2, k - sides - 1, k, k - 1)
      if (height === h && j > 1 && j < sides) b.ids.push(first, k - 1, k)
    }
  }
  return center(1)
}

function bunch(b, f, u, v, w, i, j) {
  const a = i + j * 2.4,
    seed = 47 * i + j,
    length = 0.38 + hash(seed + 58) * 0.26
  const ink = [0x953d18, 0xbc681f, 0xb3521a, 0xbd7827][seed % 4]
  // Include the fruit stalk in the short-range draw. Both ends disappear
  // together when the bunch falls below useful resolution.
  const x = u + 0.52 * Math.cos(a),
    z = w + 0.52 * Math.sin(a)
  b.rod(f(u, v - 0.37, w), f(x, v - 0.78, z), 0.036, 0xbc8334, 4, 0.021)
  for (let row = 0; row <= 4; row++) {
    const t = [0, 0.22, 0.51, 0.78, 1][row]
    const width = [0.029, 0.104, 0.151, 0.14, 0.048][row]
    for (let k = 0; k <= 6; k++) {
      const az = (tau * (k % 6)) / 6 + a
      const radius = width * (0.87 + 0.24 * hash(70 * seed + (k % 6) * 5 + row))
      const p = b.v(
        f(
          x + radius * Math.cos(az) + t * 0.107 * Math.cos(a),
          v - 0.755 - length * t + 0.024 * Math.sin(az) * t,
          z + radius * Math.sin(az) + t * 0.107 * Math.sin(a),
        ),
        ink,
        0.55 + 0.45 * Math.sin(t * 2.11),
        k / 6,
        t,
      )
      if (row && k) b.join(p - 8, p - 7, p, p - 1)
      if (row === 4 && k > 1 && k < 6) b.ids.push(p - k, p - 1, p)
    }
  }
}

function crown(b, f, u, v, w, i, fronds, ground) {
  for (let j = 0; j < 31; j++) {
    const seed = 132 * i + j,
      t = j / 31
    const a = j * 2.4 + i + 0.24 * hash(seed + 546)
    const dx = Math.cos(a),
      dz = Math.sin(a)
    const length = (2.58 + 1.07 * hash(seed)) * (1 - 0.73 * t ** 3)
    const arc = 0.63 + 1.96 * t + 0.38 * hash(seed + 14)
    const fall = 0.24 + 2.94 * (1 - t) ** 1.38 + 0.58 * hash(seed + 721)
    const width = 0.31 + 0.125 * hash(seed + 97)
    const twist = 0.48 * (hash(seed + 76) - 0.5)
    const dry = j < 3 || (j < 7 && hash(seed + 98) < 0.24)
    const ink = dry
      ? [0x967046, 0x73573a][j % 2]
      : [0x43512a, 0x455d31, 0x606e39, 0x6b793c, 0x80904c, 0x98a354][
          Math.floor(t * 5.99)
        ]
    // Fold and curl each spray around its own curved rachis.
    for (let k = 0; k <= 5; k++) {
      const s = k / 5,
        reach = s * length,
        bend = reach * s * twist
      const y = v - 0.53 * (1 - t) + arc * s * (2 - s) - fall * s * s
      for (let l = -1; l <= 1; l++) {
        const offset = l * width
        const p = b.v(
          f(
            u + reach * dx + (bend - offset) * dz,
            y - Math.abs(offset) * (0.21 + 0.32 * s) + offset * s * twist,
            w + reach * dz - (bend - offset) * dx,
          ),
          ink,
          0.52 + 0.55 * s - 0.095 * l,
          (1 + l) * 0.5,
          s,
        )
        if (k && l > -1) b.join(p - 4, p - 1, p, p - 3)
        // Sample real midribs at their root, bend and tip. Every other
        // frond resolves on the 37.5 cm sand shadow grid.
        if (!(j % 2) && !l && (k === 0 || k === 3 || k === 5))
          fronds.push(b.xyz[3 * p], y - ground, b.xyz[3 * p + 2])
      }
    }
  }
}

// Dry fronds under the outer trees fold over the sand. Reuse the same
// cutout as the canopy and keep their tips clear of the wet channel.
function litter(b, f, x, z, i) {
  const center = { x: basinX, z: basinZ }
  for (let j = 0; j < 2; j++) {
    const seed = 73 * i + j
    const a = tau * hash(seed + 211)
    const dx = Math.sin(a),
      dz = Math.cos(a)
    const length = 0.84 + hash(seed + 86) * 0.73
    const u = x + dx * 0.42 + dz * 0.23
    const v = z + dz * 0.42 - dx * 0.23
    if (
      irrigated(center, u, v) ||
      irrigated(center, u + length * dx, v + length * dz)
    )
      continue
    for (let k = 0; k <= 3; k++) {
      const s = k / 3
      for (let side = -1; side <= 1; side++) {
        const d = side * 0.23 + 0.16 * s * s
        const p = u + dx * length * s + dz * d,
          q = v + dz * length * s - dx * d
        const h =
          f.ground(p, q) +
          0.029 +
          0.055 * Math.sin(s * Math.PI) -
          Math.abs(side) * 0.058
        const next = b.v(
          f(p, h, q),
          j ? 0x816038 : 0xa27e48,
          0.54 + 0.41 * s,
          (side + 1) / 2,
          s,
        )
        if (k && side > -1) b.join(next - 4, next - 1, next, next - 3)
      }
    }
  }
}

export function datePalms({ palms, add, f, cast, standard, fronds }) {
  const wood = new Batch(),
    leaves = new Batch(),
    clusters = new Batch()
  const seams = []
  palms.forEach((tree, i) => {
    const { x, z, h } = tree
    const ground = f.ground(x, z)
    const [u, v, w] = trunk(wood, f, tree, ground, i, seams)
    crown(leaves, f, u, v, w, i, fronds, ground)
    litter(leaves, f, x, z, i)
    for (let j = 0; j < 3 + (i % 2); j++) bunch(clusters, f, u, v, w, i, j)
    cast(x, z, 0.35, h, 0, 0.94, 0.25)
    cast(u, w, 1.46, h + 0.51, h - 0.78, 0.81, 1.32)
  })
  const trunkMesh = add(
    wood,
    standard({ map: (bark ??= tile(128, 128, scars)) }),
    'Palm fibre',
  )
  const n = trunkMesh.geometry.attributes.normal
  for (const [i, j] of seams) {
    const x = n.getX(i) + n.getX(j),
      y = n.getY(i) + n.getY(j),
      z = n.getZ(i) + n.getZ(j)
    const inv = 1 / Math.hypot(x, y, z)
    n.setXYZ(i, x * inv, y * inv, z * inv)
    n.setXYZ(j, x * inv, y * inv, z * inv)
  }
  add(
    leaves,
    standard({
      side: DoubleSide,
      map: (foliage ??= tile(96, 192, pinnae)),
      alphaTest: 0.46,
      roughness: 0.98,
    }),
    'Pinnate foliage',
  )
  add(
    clusters,
    standard({ map: (fruit ??= tile(64, 64, dates)), roughness: 0.65 }),
    'Ripening dates',
    47,
  )
}
