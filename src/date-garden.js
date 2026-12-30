import { Batch, hash, tau } from './expedition-art-mesh.js'
import { datePalms } from './date-palms.js'
import {
  basinX,
  basinZ,
  radius,
  inletX,
  halfWidth,
  channelStart,
  channelEnd,
} from './garden-layout.js'

const stone = [0x987d5c, 0xa38865, 0xb39570, 0x977b59, 0xb99870, 0xa48562]
const green = [0x647436, 0x526033, 0x90944c, 0x89733c, 0x526932]

// The base course is darkened by capillary rise. Wedge-shaped stones
// meet along radial joints, with the coping lapping the joints below.
function cistern({ rock, f, cast }, level) {
  const n = 36
  for (let row = 0; row < 3; row++) {
    const inner = [2.74, 2.74, 2.687][row]
    const outer = [3.18, 3.18, 3.233][row]
    const height = [level + 0.025, level + 0.188, level + 0.264][row]
    const base = [level - 0.63, level + 0.025, level + 0.188][row]
    const at = (a, y, r) =>
      f(basinX + Math.sin(a) * r, y, basinZ + Math.cos(a) * r)
    for (let i = 0; i < n; i++) {
      const seed = 71 * row + i
      const p = (tau * (i + (row % 2) * 0.5)) / n,
        q = p + tau / n
      const ink = stone[Math.floor(hash(seed + 55) * 6)]
      const top = height + (row === 2 ? 0.022 * hash(seed + 29) : 0)
      const a = at(p, base, inner),
        b = at(q, base, inner),
        c = at(q, base, outer),
        d = at(p, base, outer)
      const A = at(p, top, inner),
        B = at(q, top, inner),
        C = at(q, top, outer),
        D = at(p, top, outer)
      rock.face(a, A, B, b, ink, row === 0 ? 0.36 : 0.78)
      rock.face(d, c, C, D, ink, [0.51, 0.88, 1][row])
      if (row === 2) {
        rock.face(A, D, C, B, ink, 1.19)
        rock.face(a, d, D, A, ink, 0.7)
        rock.face(b, B, C, c, ink, 0.7)
        // A narrow, shaded reveal below the lip.
        rock.face(a, b, c, d, ink, 0.5)
      }
      if (row === 0 && i % 2 === 0)
        cast(
          basinX + 2.95 * Math.sin(p),
          basinZ + 2.95 * Math.cos(p),
          0.64,
          0.43,
          0,
          0.78,
        )
    }
  }
}

// Original 8.4 m solid sill. A recessed sluice with a timber slide and
// lifting beam feeds a lined, water-filled runnel, closed at its far end.
function sluice({ rock, f, cast }, level) {
  const wall = (x, y, z, w, h, d, ink) => rock.box(f, x, y, z, w, h, d, ink)
  wall(0, 0.22, 5.4, 8.35, 0.79, 0.64, 0x68503a)
  for (let row = 0; row < 4; row++) {
    const n = row === 3 ? 16 : row % 2 ? 12 : 13,
      width = 8.4 / n
    for (let j = 0; j < n; j++) {
      const seed = 17 * row + j
      const x = width * (j + 0.5) - 4.2
      wall(
        x,
        [-0.014, 0.31, 0.51, 0.67][row],
        5.4 + 0.022 * (hash(seed) - 0.5),
        width - 0.007,
        [0.46, 0.206, 0.196, 0.13][row],
        row === 3 ? 0.78 : 0.68,
        stone[(j + row * 3) % 6],
      )
      if (!row) cast(x, 5.4, 0.46, 0.72)
    }
  }
  const gate = (dx, y, z, width, h, d, ink) =>
    wall(inletX + dx, y, z, width, h, d, ink)
  gate(0, 0.325, 5.768, 0.81, 0.46, 0.09, 0x31271c)
  for (let j = 0; j < 5; j++)
    gate(
      (j - 2) * 0.136,
      0.417,
      5.836,
      0.13,
      0.319,
      0.067,
      [0x63482f, 0x786044, 0x71553c][j % 3],
    )
  for (const s of [-1, 1]) {
    gate(s * 0.409, 0.485, 5.86, 0.106, 0.856, 0.168, 0x563a22)
    gate(s * 0.409, 0.74, 5.867, 0.117, 0.064, 0.184, 0x423a31)
    gate(s * 0.409, 0.34, 5.867, 0.117, 0.055, 0.184, 0x423a31)
  }
  gate(0, 0.847, 5.86, 1.13, 0.091, 0.136, 0x826043)
  gate(0, 0.634, 5.889, 0.072, 0.644, 0.071, 0x674825)
  gate(0, 0.923, 5.901, 0.268, 0.055, 0.094, 0x45352a)
  const dz = (channelEnd - 5.734) / 10
  for (const side of [-1, 1]) {
    for (let i = 0; i < 10; i++) {
      const x = inletX + 0.69 * side,
        z = 5.734 + (i + 0.5) * dz
      const bottom = f.ground(x, z) - 0.38
      const wet = level + 0.038 + 0.014 * hash(i)
      wall(x, (bottom + wet) / 2, z, 0.49, wet - bottom, dz + 0.002, 0x705a41)
      const top = level + 0.167 + 0.012 * hash(37 + i + side)
      wall(
        x,
        (wet + top) / 2,
        z,
        0.514,
        top - wet,
        dz - 0.007,
        stone[(i + 4 + side) % 6],
      )
      cast(x, z, 0.37, top)
    }
  }
  gate(0, level - 0.137, channelEnd + 0.124, 1.855, 0.592, 0.306, 0x937454)
  cast(inletX, channelEnd, 0.52, 0.33)
}

// Raised earthen irrigation rings break up the level sand under the
// palms. A low lip, damp core and volunteer grasses follow the same floor.
function undergrowth({ f, body, cast, palms }) {
  function tuft(x, z, i, scale) {
    const y = f.ground(x, z) - 0.055
    for (let j = 0; j < 7; j++) {
      const k = 97 * i + 17 * j,
        a = k * 2.4 + hash(k + 4)
      const dx = Math.sin(a),
        dz = Math.cos(a)
      const h = (0.22 + 0.44 * hash(k + 3)) * scale
      const r = (0.15 + 0.36 * hash(k + 8)) * scale
      const p = body.v(f(x - 0.04 * dz, y, z + 0.04 * dx), green[j % 5], 0.38)
      body.v(f(x + 0.04 * dz, y, z - 0.04 * dx), green[j % 5], 0.38)
      body.v(
        f(
          x + dx * r * 0.48 + 0.027 * dz,
          y + h * 0.84,
          z + dz * r * 0.48 - 0.027 * dx,
        ),
        green[j % 5],
        0.94,
      )
      body.v(
        f(
          x + dx * r * 0.48 - 0.027 * dz,
          y + h * 0.84,
          z + dz * r * 0.48 + 0.027 * dx,
        ),
        green[j % 5],
        0.98,
      )
      body.v(f(x + dx * r, y + h, z + dz * r), green[(j + 2) % 5], 1.2)
      body.join(p, p + 1, p + 2, p + 3)
      body.ids.push(p + 3, p + 2, p + 4)
    }
  }
  palms.forEach(({ x, z }, i) => {
    const n = 13
    for (let ring = 0; ring < 4; ring++)
      for (let k = 0; k < n; k++) {
        const a = i + (tau * k) / n
        const d =
          [0.21, 0.49, 0.74, 1.08][ring] * (0.72 + 0.42 * hash(i * 43 + k))
        const u = x + Math.sin(a) * d,
          w = z + Math.cos(a) * d
        const h =
          [0.075, 0.035, 0.045, -0.081][ring] + 0.061 * hash(i * 257 + k)
        const p = body.v(
          f(u, f.ground(u, w) + h, w),
          [0x423328, 0x5b442e, 0x715539, 0x8d6948][ring],
          0.39 + 0.63 * hash(k * 3 + i),
        )
        if (ring) {
          const q = k === n - 1 ? p + 1 - n : p + 1
          body.join(p - n, p, q, q - n)
        }
      }
    cast(x, z, 1.27, 0.15, 0, 0.96)
    for (let j = 0; j < 6; j++) {
      const a = i * 1.17 + j * 2.42
      const d = 0.53 + 0.49 * hash(31 * i + j)
      const u = x + d * Math.sin(a),
        w = z + d * Math.cos(a)
      if (
        Math.hypot(u - basinX, w - basinZ) < 3.51 ||
        (w > 4.67 && w < 6.22 && Math.abs(u) < 4.6)
      )
        continue
      if (w > 5.4 && Math.abs(u - inletX) < 1.26) continue
      tuft(u, w, 41 * i + j, 0.65 + 0.69 * hash(i + 17 * j))
    }
  })
  for (let j = 0; j < 52; j++) {
    const a = j * 2.4,
      d = 3.44 + hash(j * 31) * 1.04
    const x = basinX + Math.sin(a) * d,
      z = basinZ + Math.cos(a) * d
    if (z > 4.74) continue
    tuft(x, z, 370 + j, 0.7 + 0.94 * hash(71 * j))
  }
  for (let j = 0; j < 17; j++) {
    const side = j % 2 ? 1 : -1
    const z = 6.12 + hash(89 * j) * 7.39
    tuft(
      inletX + side * (1.26 + 0.65 * hash(27 * j)),
      z,
      j + 703,
      0.56 + 0.57 * hash(j * 7),
    )
  }
}

export function oasis(ctx) {
  const { f, add, standard } = ctx
  datePalms(ctx)
  const level = f.ground(basinX, basinZ) + 0.142
  cistern(ctx, level)
  sluice(ctx, level)
  undergrowth(ctx)
  const water = new Batch()
  const center = f(basinX, level, basinZ)
  water.v(center, 0xffffff)
  for (let i = 0; i < 48; i++) {
    const a = (tau * i) / 48
    const k = water.v(
      f(basinX + Math.sin(a) * radius, level, basinZ + Math.cos(a) * radius),
      0xffffff,
    )
    water.ids.push(0, k, 1 + ((i + 1) % 48))
  }
  water.face(
    f(inletX - halfWidth, level, channelStart),
    f(inletX - halfWidth, level, channelEnd),
    f(inletX + halfWidth, level, channelEnd),
    f(inletX + halfWidth, level, channelStart),
    0xffffff,
  )
  const pool = add(
    water,
    standard({ color: 0x385750, roughness: 0.22 }),
    'Oasis pool',
  )
  pool.userData.basin = center
  pool.castShadow = false
}
