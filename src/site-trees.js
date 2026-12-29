import * as T from 'three/webgpu'
import { Batch, hash, tau } from './expedition-art-mesh.js'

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
function palm({ f, wood: b, leaves, cast, fine }, tree, i) {
  const { x, z, h, lean } = tree,
    y = f.ground(x, z)
  const p = (t) => [
    x + h * lean * t * t,
    y + h * t,
    z + 0.16 * Math.sin(t * 3.1 + i) * t,
  ]
  const bark = [0x806249, 0x83684f, 0x876a51, 0x765941, 0x86644a]
  const ring = Math.ceil(h / 0.25)
  for (let j = 0; j < ring; j++) {
    const t = j / ring,
      r = 0.243 + 0.104 * Math.exp(-9 * t) + 0.048 * t ** 6
    b.rod(
      j ? f(...p(t)) : f(x, y - 0.31, z),
      f(...p((j + 1) / ring)),
      r + 0.013,
      bark[(j + i) % 5],
      9,
      r - 0.006,
    )
  }
  const [u, v, w] = p(1)
  for (let j = 0; j < 28; j++) {
    const a = j * 2.4 + i,
      seed = 72 * i + j,
      t = j / 28
    const l = (2.83 + 0.7 * hash(seed)) * (1 - t ** 3 * 0.65)
    const shade = [0x697033, 0x4e592f, 0x4a612f, 0x677538, 0x748344, 0x9a9851]
    const hue = j < 4 ? 0x806644 : shade[Math.floor(t * 5.99)]
    fan(
      leaves,
      f,
      u,
      v - 0.76 * (1 - t),
      w,
      a,
      l,
      0.32 + 0.12 * hash(seed + 10),
      0.62 + t * 1.99,
      2.64 * (1 - t) + 0.3,
      hue,
      6,
    )
    b.rod(
      f(u, v - 0.81 * (1 - t), w),
      f(
        u + 0.46 * Math.cos(a),
        v - 0.62 * (1 - t) + 0.32 * t,
        w + 0.46 * Math.sin(a),
      ),
      0.116,
      0x766235,
      5,
      0.045,
    )
  }
  // Small, drooping bunches instead of the large orange polyhedra.
  for (let j = 0; j < 4; j++) {
    const a = i + j * 1.57,
      dx = u + 0.52 * Math.cos(a),
      dz = w + 0.52 * Math.sin(a)
    b.rod(f(u, v - 0.45, w), f(dx, v - 0.86, dz), 0.038, 0x885626, 5, 0.022)
    for (let k = 0; k < 9; k++) {
      fine.rod(
        f(dx, v - 0.82, dz),
        f(
          dx + 0.145 * Math.cos(k * 2.4),
          v - 1.12 - hash(11 * i + k) * 0.37,
          dz + 0.145 * Math.sin(k * 2.4),
        ),
        0.048,
        k % 2 ? 0xb66523 : 0x9c4a21,
        5,
        0.027,
        true,
      )
    }
  }
  cast(x, z, 0.34, h, 0, 0.89, 0.25)
  cast(u, w, 2.35, h + 0.56, h - 0.6, 0.68, 2.28)
}
function oasis(ctx) {
  const { f, rock, body, cast, palms, add, standard } = ctx
  palms.forEach((p, i) => palm(ctx, p, i))
  // A trunk on the western bank stands 3.1 m from the original axis.
  // Offset the basin while keeping the full-width stone sill in place.
  const basin = 0.86,
    inlet = -1.28
  const water = new Batch(),
    level = f.ground(basin, 3.2) + 0.065
  const center = water.v(f(basin, level, 3.2), 0xffffff)
  for (let i = 0; i < 48; i++) {
    const a = (i * tau) / 48
    const k = water.v(
      f(basin + 2.86 * Math.sin(a), level, 3.2 + 2.86 * Math.cos(a)),
      0xffffff,
    )
    water.ids.push(center, k, 1 + ((i + 1) % 48))
  }
  add(water, standard({ color: 0x3d5a5c, roughness: 0.13 }), 'Oasis pool')
  for (let i = 0; i < 32; i++) {
    const a = (i * tau) / 32,
      dx = Math.sin(a),
      dz = Math.cos(a)
    const at = (x, y, z) =>
      f(basin + dx * (3 + z) + dz * x, level + y, 3.2 + dz * (3 + z) - dx * x)
    const top = 0.14 + 0.08 * hash(i + 9)
    rock.box(
      at,
      0,
      top - 0.42,
      0,
      0.61,
      0.84,
      0.49,
      i % 3 === 0 ? 0xa18062 : 0xb59876,
    )
    rock.box(at, 0, top + 0.045, 0, 0.589, 0.09, 0.56, 0xc1a17d)
    if (i % 3)
      for (let j = 0; j < 7; j++) {
        const s = hash(i * 117 + j),
          t = hash(22 * j + i)
        const x = basin + dx * (3.41 + 0.58 * s),
          z = 3.2 + dz * (3.41 + 0.58 * s)
        if (z > 5.79 && Math.abs(x - inlet) < 1.08) continue
        const y = f.ground(x, z)
        body.rod(
          f(x, y - 0.07, z),
          f(x + t * 0.48 - 0.24, y + 0.34 + s * t * 0.76, z + s * 0.23),
          0.044,
          j % 3 ? 0x657332 : 0xb49d51,
          4,
          0.001,
        )
      }
  }
  // The sill is also a drivable-world collision shape. Keep its footprint,
  // but lay smaller stones across it and let the coping follow the grade.
  const pale = [0xa38664, 0x998263, 0xb59976, 0x977456, 0xb1906c]
  for (let row = 0; row < 4; row++) {
    const n = row === 3 ? 16 : row % 2 ? 12 : 13,
      w = 8.4 / n
    for (let j = 0; j < n; j++) {
      const x = w * (j + 0.5) - 4.2
      const z = 5.4 + 0.032 * (hash(j * 13 + row) - 0.5)
      const y = f.ground(x, z)
      rock.box(
        f,
        x,
        y + [-0.014, 0.31, 0.51, 0.67][row],
        z,
        w - 0.008,
        [0.46, 0.206, 0.196, 0.13][row],
        row === 3 ? 0.78 : 0.68,
        pale[(j + row * 3) % 5],
      )
      if (row === 0) cast(x, z, 0.46, 0.68)
    }
  }
  // A narrow irrigation channel and low clumps of bank grass draw the
  // eye from the dry approach to the reflected palms. Bias the inlet
  // west of the trunk at (0.6, 7.2) so the coping clears its roots.
  for (const side of [-1, 1])
    for (let i = 0; i < 10; i++) {
      const x = inlet + 0.69 * side,
        z = 6.27 + i * 0.73
      const y = f.ground(x, z)
      rock.box(f, x, y - 0.094, z, 0.49, 0.66, 0.746, pale[(i + 4 + side) % 5])
      rock.box(
        f,
        x,
        y + 0.258,
        z,
        0.484,
        0.101,
        0.717,
        pale[(i + 3 + side) % 5],
      )
      cast(x, z, 0.37, 0.34)
    }
  for (let j = 0; j < 42; j++) {
    const a = j * 2.4,
      d = 3.63 + hash(62 * j) * 1.17
    const x = basin + Math.sin(a) * d,
      z = 3.2 + Math.cos(a) * d
    if (z > 4.86 && (z < 5.98 || Math.abs(x - inlet) < 1.08)) continue
    const y = f.ground(x, z) - 0.046
    for (let k = 0; k < 11; k++) {
      const seed = 71 * j + k
      const t = 2.4 * k + hash(seed + 124),
        dx = Math.cos(t),
        dz = Math.sin(t)
      const r = 0.16 + 0.29 * hash(seed + 41),
        h = 0.19 + 0.36 * hash(seed + 47)
      const ink = [0x60652e, 0x97924b, 0x9a8348, 0x7d7836][k % 4]
      const u = 0.046 * dz,
        v = -0.046 * dx
      body.face(
        f(x - u, y, z - v),
        f(x + u, y, z + v),
        f(x + dx * r + u * 0.23, y + h, z + dz * r + v * 0.23),
        f(x + dx * r - u * 0.23, y + h, z + dz * r - v * 0.23),
        ink,
      )
    }
  }
  cast(basin, 3.2, 3.7, 0.52)
}
export const plantations = { ghaf, oasis }
