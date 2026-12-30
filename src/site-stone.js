import { hash, tau } from './expedition-art-mesh.js'
import { waterway } from './falaj.js'

const sand = [0xbc976c, 0xb99069, 0xbd9a78, 0xb59170, 0xa88165, 0xc5a583]
const dark = 0x41342b
const half = Math.PI / 2
function turn(a, x = 0, y = 0, z = 0) {
  const c = Math.cos(a),
    s = Math.sin(a)
  return (u, v, w) => [x + c * u + s * w, v + y, z + c * w - s * u]
}

// Mortar is a continuous ring. Each neighbour shares the seam and each
// face shares its corners with its bevels, softening the exposed arrises
// without extra normal maps. Six vertices instead of twenty per stone.
function course(b, f, y, h, r, top, count, seed) {
  const step = tau / count,
    offset = (seed % 2) * 0.5
  const angle = (i) =>
    (i + offset + 0.264 * (hash(i * 41 + seed * 29) - 0.5)) * step
  const point = (a, t, radius) =>
    f(Math.sin(a) * radius, t, Math.cos(a) * radius)
  const base = b.xyz.length / 3
  const dust = 0.74 + 0.26 * Math.min(1, y * 0.33)
  // A darker undercut follows the overhanging cornice.
  const shade =
    dust * (1 - 0.24 * Math.max(0, 1 - Math.abs(18.9 - y - h) / 0.95))
  let a = angle(0)
  for (let i = 0; i < count; i++) {
    const q = seed * 991 + i * 67
    const next = (i + 1) % count
    const end = next ? angle(next) : angle(0) + tau
    const level = (0.82 + 0.17 * hash(q + 6)) * shade
    const ink = sand[Math.floor(hash(q + 7) * sand.length)]
    const depth = 0.004 + 0.023 * hash(q)
    const l = b.v(point(a, y, r - 0.054), 0x937457, 0.7 * shade)
    const u = b.v(point(a, y + h, top - 0.054), 0x937457, 0.74 * shade)
    const e = b.v(point(a + 0.003, y + 0.012, r + depth), ink, level * 0.93)
    const g = b.v(point(end - 0.003, y + 0.012, r + depth), ink, level * 0.95)
    const G = b.v(
      point(end - 0.005, y + h - 0.014 - 0.032 * hash(q + 3), top + depth),
      ink,
      level,
    )
    const E = b.v(point(a + 0.005, y + h - 0.014, top + depth), ink, level)
    const right = base + next * 6
    b.join(e, g, G, E)
    b.join(l, right, g, e)
    b.join(right, right + 1, G, g)
    b.join(right + 1, u, E, G)
    b.join(u, l, e, E)
    a = end
  }
}
function rubble(b, f, x, z, size, seed) {
  const y = f.ground(x, z),
    n = 8 + (seed % 4)
  const flat = 0.38 + 0.51 * hash(seed * 191 + 44)
  const height = size * (0.24 + 0.41 * hash(seed * 31 + 82))
  const shift = 0.32 * (hash(seed * 43 + 67) - 0.5)
  const point = (i, k) => {
    i %= n
    const a = ((i + 0.37 * (hash(seed * 47 + i + 64) - 0.5)) * tau) / n + seed
    const r =
      size *
      (0.62 + 0.46 * hash(seed * 17 + i)) *
      (k === 2 ? 0.39 + 0.48 * hash(seed * 55 + i) : 1)
    const dx = Math.sin(a) * r + shift * k * size
    const dz = flat * Math.cos(a) * r
    return f(
      x + dx,
      y +
        height *
          [
            -1.7,
            0.033 + 0.61 * hash(seed * 39 + i + 231),
            0.69 + 0.19 * hash(seed + i),
          ][k] +
        0.13 * dx +
        shift * dz,
      z + dz,
    )
  }
  for (let i = 0; i < n; i++) {
    const color = sand[seed % sand.length]
    for (let j = 0; j < 2; j++)
      b.face(
        point(i, j),
        point(i + 1, j),
        point(i + 1, j + 1),
        point(i, j + 1),
        color,
        0.55 + 0.17 * j + 0.1 * hash(seed * 8 + i),
      )
    b.ids.push(
      b.v(point(i, 2), color, 0.91),
      b.v(point(i + 1, 2), color, 0.88),
      b.v(f(x, y + 0.97 * height, z), color, 0.99),
    )
  }
}
function watchtower({ f, rock: b, body, fine, cast }) {
  const cone = (y) => 4.33 - (1.4 * y) / 19
  const wall = (a) => {
    const t = turn(a)
    return (x, y, z) => f(...t(x, y, z))
  }
  b.rod(f(0, -4, 0), f(0, 19.14, 0), 4.61, 0x957555, 56, 2.88, true)
  // The bottom two courses are entirely enclosed by the battered plinth.
  for (let i = 2; i < 42; i++) {
    const y = (i * 19) / 42,
      h = 19 / 42
    course(
      b,
      f,
      y,
      h,
      cone(y),
      cone(y + h),
      Math.round((tau * cone(y)) / 0.72),
      i,
    )
  }
  for (let i = 0; i < 4; i++)
    course(b, f, 0.32 * i, 0.32, 5.15 - i * 0.17, 4.98 - i * 0.17, 43, i + 80)
  // Fill the exposed lip where the lower courses step back to the shaft.
  b.rod(f(0, -3.7, 0), f(0, 0.02, 0), 5.24, 0x806245, 40, 5.09, true)
  b.rod(f(0, 0, 0), f(0, 1.27, 0), 5.09, 0xa88561, 43, 4.43, true)
  for (let i = 0; i < 2; i++)
    course(b, f, 19 + i * 0.4, 0.4, 3.24 + i * 0.14, 3.38, 32, 90 + i)
  b.rod(f(0, 18.87, 0), f(0, 19.76, 0), 3.16, 0x987456, 42, 3.34, true)
  for (let i = 0; i < 14; i++) {
    const a = (tau * i) / 14
    if (Math.cos(a - 2.2) > 0.35 && i % 3 !== 0) continue
    const frame = wall(half - a),
      h = 1.09 - (i % 3) * 0.23
    b.box(frame, 0, 19.75 + h / 2, 3.05, 0.87, h, 0.6, sand[i % 6])
    b.box(frame, 0, 19.75 + h, 3.05, 0.75, 0.13, 0.52, 0xc8a37b)
  }
  // Recessed ventilation slits, cornice timbers and the elevated shutter.
  for (let row = 0; row < 2; row++)
    for (let i = 0; i < 6; i++) {
      const a = (i * tau) / 6 + row * 0.5,
        w = wall(half - a)
      const y = row ? 15.4 : 11.5,
        r = cone(y) + 0.095
      body.box(w, 0, y, r, 0.22, 1.06, 0.106, 0x291f19)
      for (const s of [-1, 1])
        b.box(w, 0.174 * s, y, r + 0.031, 0.13, 1.14, 0.22, sand[2])
      b.box(w, 0, y + 0.57, r, 0.6, 0.12, 0.36, sand[1])
      b.box(w, 0, y - 0.58, r, 0.52, 0.1, 0.34, sand[3])
      body.box(w, 0, 18.79, 3.08, 0.18, 0.18, 1.1, dark)
    }
  const lintel = cone(6.4) + 0.12
  body.box(f, 0, 6.36, lintel, 1.64, 2.38, 0.19, 0x271913)
  for (let j = -3; j <= 3; j++)
    body.box(
      f,
      j * 0.191,
      6.37,
      lintel + 0.108,
      0.18,
      2.08,
      0.058,
      j % 2 ? 0x754728 : 0x633620,
    )
  for (const s of [-1, 1])
    b.box(f, 0.88 * s, 6.36, lintel, 0.22, 2.4, 0.42, sand[3])
  for (const y of [5.29, 6.34, 7.37]) {
    body.box(f, 0, y, lintel + 0.158, 1.39, 0.1, 0.06, dark)
    for (let j = -3; j <= 3; j++)
      fine.rod(
        f(j * 0.19, y, lintel + 0.18),
        f(j * 0.19, y, lintel + 0.22),
        0.024,
        0xb2894c,
        7,
        0.026,
        true,
      )
  }
  for (const y of [5.14, 7.6])
    body.box(f, 0, y, lintel + 0.07, 2.16, 0.19, 0.56, 0x503622)
  for (let i = 0; i < 44; i++) {
    const a = i * 2.4,
      d = 5 + hash(i + 123) * 3
    rubble(
      b,
      f,
      Math.cos(a) * d,
      Math.sin(a) * d,
      0.19 + 1.12 * hash(9 * i + 2) ** 2,
      i,
    )
  }
  cast(0, 0, 5.18, 1.28, 0, 1, 4.47)
  cast(0, 0, 4.24, 19, 1.28, 1, 2.94)
  cast(0, 0, 3.32, 20.45, 19, 0.91, 3.36)
}

// Offset the joints of the tomb walls. Sample each corner on
// the triangular heightfield so a long course can follow uneven ground.
function block(b, f, x, z, y, h, w, d, angle, color, wear = 0) {
  const rot = turn(angle)
  const p = (u, v, t) => {
    const [a, , c] = rot(u, 0, t)
    return f(x + a, f.ground(x + a, z + c) + v + wear * (u + t), z + c)
  }
  b.box(p, 0, y + h * 0.5, 0, w, h, d, color)
}
function falaj(site) {
  waterway(site)
  const { f, rock: b } = site
  for (let i = 0; i < 34; i++) {
    const z = -22 + hash(i + 152) * 45
    rubble(
      b,
      f,
      (1.08 + hash(43 * i + 81) * 1.88) * (i % 2 ? 1 : -1),
      z,
      0.12 + 0.3 * hash(i + 7),
      i,
    )
  }
}
function tomb({ f, rock: b, cast }) {
  // An incomplete double ring with radial internal dividers.
  for (let j = 0; j < 40; j++) {
    const a = (tau * j) / 40,
      h = Math.floor(2 + 1.83 * (1 + Math.cos(a - 1)) + 0.84 * hash(j + 84))
    for (let i = 0; i < h; i++) {
      if (j === 24 && i > 0) continue
      const q = a + ((i % 2) * tau) / 80
      for (const r of [3.79, 4.34]) {
        const x = r * Math.sin(q),
          z = r * Math.cos(q)
        block(
          b,
          f,
          x,
          z,
          0.244 * i - 0.085,
          0.24 + hash(i + 12 * j) * 0.018,
          r * 0.153,
          0.51,
          q,
          sand[(j + 2 * i + (r > 4 ? 2 : 0)) % 6],
          0.077 * hash(j + 8 * i),
        )
      }
    }
    cast(4.08 * Math.sin(a), 4.08 * Math.cos(a), 0.685, h * 0.242)
  }
  for (const z of [-1.24, 1.24])
    for (let i = -4; i <= 4; i++)
      for (let row = 0; row < 2; row++)
        block(
          b,
          f,
          i * 0.636 + row * 0.23,
          z,
          row * 0.24 - 0.08,
          0.236,
          0.624,
          0.496,
          0.031 * i,
          sand[(i + 4 + row) % 6],
        )
  for (let i = 0; i < 52; i++) {
    const a = 2.4 * i,
      r = i < 30 ? 4.79 + hash(i + 11) * 2.3 : 3 * hash(i + 97)
    rubble(
      b,
      f,
      r * Math.sin(a),
      r * Math.cos(a),
      0.16 + 0.38 * hash(i + 22),
      i + 14,
    )
  }
}
function fossilbed({ f, rock: b, fine, cast }) {
  // Radially fractured bedding with embedded coiled shells. Both shell
  // sections and the host strata use the same local tilt.
  for (const [cx, cz, rx, rz, angle] of [
    [-1.4, 0.8, 2.58, 1.71, 0.24],
    [2.2, -1.1, 2.1, 1.48, -0.5],
  ]) {
    const rot = turn(angle)
    function at(x, y, z) {
      const [dx, , dz] = rot(x, y, z)
      return f(
        cx + dx,
        f.ground(cx + dx, cz + dz) + y + 0.084 * x - 0.073 * z,
        cz + dz,
      )
    }
    const pt = (i, t) => {
      const a = (tau * (i % 36)) / 36
      const r =
        (1.23 - 0.067 * t) * (0.87 + 0.29 * hash(73 * (i % 36) + 82)) +
        0.05 * Math.sin(a * 3 + t * 2.6)
      return at(
        rx * r * Math.sin(a),
        t
          ? 0.012 +
              0.138 * t +
              0.094 * Math.cos(3 * a + 0.21 * t) +
              0.126 * (hash((i % 36) + t * 26) - 0.5)
          : -0.66,
        rz * r * Math.cos(a),
      )
    }
    for (let i = 0; i < 36; i++) {
      for (let k = 0; k < 5; k++)
        b.face(
          pt(i, k),
          pt(i + 1, k),
          pt(i + 1, k + 1),
          pt(i, k + 1),
          [0x815944, 0x92684c, 0xa07b54, 0x926f52, 0xac835c][k],
          0.68 + 0.28 * hash(i + 421),
        )
      b.ids.push(
        b.v(pt(i, 5), 0xb58e67),
        b.v(pt(i + 1, 5), 0xb58e67),
        b.v(at(0, 0.73, 0), 0xb28a63),
      )
    }
    for (const [x, z, size] of [
      [-0.64, 0.27, 0.48],
      [0.79, -0.58, 0.3],
      [0.47, 0.54, 0.231],
    ]) {
      const point = (i) => {
        const a = (i * tau) / 22,
          r = size * (0.069 + 0.931 * (i / 49) ** 1.7)
        return at(x + Math.sin(a) * r, 0.745, z + Math.cos(a) * r)
      }
      for (let j = 0; j < 49; j++) {
        const r = size * (0.043 + 0.19 * (j / 49) ** 1.7)
        fine.rod(
          point(j),
          point(j + 1),
          r,
          j % 2 ? 0xd3b78d : 0xb7926f,
          7,
          r * 1.06,
          true,
        )
      }
    }
    // Detached talus gathers at the broken edges of each shelf.
    for (let i = 0; i < 45; i++) {
      const a = i * 2.4,
        d = 0.83 + hash(i * 83 + 71) * 0.59
      const [dx, , dz] = rot(rx * d * Math.cos(a), 0, rz * d * Math.sin(a))
      rubble(
        b,
        f,
        cx + dx,
        cz + dz,
        0.11 + 0.91 * hash(i * 29 + 382) ** 2,
        i + 15,
      )
    }
    cast(cx, cz, rx, 0.96)
  }
  for (let i = 0; i < 47; i++) {
    const a = tau * i * 0.381,
      r = 3.6 + hash(9 * i + 8) * 4.45
    rubble(
      b,
      f,
      r * Math.sin(a),
      r * Math.cos(a),
      0.16 + hash(i + 31) ** 2 * 0.98,
      i,
    )
  }
}
export const masonry = { watchtower, tomb, falaj, fossilbed }
