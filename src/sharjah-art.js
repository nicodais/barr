import { hash, tau } from './expedition-art-mesh.js'
import { ledge, levels, sectors } from './sharjah-layout.js'

const soot = 0x322820,
  timber = 0x73482c,
  lime = 0xd1b48e
const plaster = [0xd6c7a7, 0xd7b694, 0xc0ad8b]
const shutter = [0x416960, 0x436977, 0x92704c]
const adobe = [0xb08459, 0x99704a, 0xab805d, 0xc19b6c, 0xa57850]
const height = (p) => p.y + p.hy

// Start the long dimension along local X. The positive Z face is
// always the outside of the building. Stepped foundations tuck below
// the same two-metre triangles sampled by suspension and collision.
function frame(f, p, angle = 0, buried = false) {
  const c = Math.cos(angle),
    s = Math.sin(angle)
  const y = buried ? 0 : f.ground(p.x, p.z)
  return (x, h, z) => f(p.x + c * x + s * z, y + h, p.z - s * x + c * z)
}
function shade(p, cast) {
  const r = Math.max(0.46, Math.min(p.hx, p.hz)),
    n = Math.ceil(Math.max(p.hx, p.hz) / r)
  for (let i = 0; i < n; i++) {
    const u = (2 * (i + 0.5)) / n - 1
    cast(
      p.x + (p.hx > r ? p.hx * u : 0),
      p.z + (p.hz > r ? p.hz * u : 0),
      r,
      height(p),
      0,
      1,
      r * 0.92,
    )
  }
}

function windowBay({ body, rock, wood }, t, x, z, ink, open) {
  rock.box(t, x, 1.06, z, 1.64, 0.105, 0.53, lime)
  rock.box(t, x, 2.5, z, 1.68, 0.148, 0.46, 0xb39571)
  for (const s of [-1, 1]) {
    wood.box(t, x + s * 0.683, 1.78, z, 0.088, 1.38, 0.28, timber)
    wood.box(t, x, 1.78 + 0.617 * s, z, 1.29, 0.085, 0.29, timber)
  }
  if (!open) {
    body.box(t, x, 1.78, z - 0.074, 1.33, 1.32, 0.09, soot)
    for (let i = -3; i <= 3; i++)
      wood.box(
        t,
        x + i * 0.177,
        1.78,
        z,
        0.169,
        1.19,
        0.064,
        i % 3 ? ink : 0x617469,
      )
    for (const h of [1.36, 2.21])
      wood.box(t, x, h, z + 0.044, 1.29, 0.064, 0.052, ink)
  } else {
    for (let j = -2; j <= 2; j++)
      body.rod(
        t(x + j * 0.217, 1.17, z + 0.065),
        t(x + j * 0.217, 2.36, z + 0.065),
        0.014,
        0x59422c,
        4,
      )
    body.box(t, x, 1.92, z + 0.08, 1.36, 0.04, 0.032, 0x59422c)
  }
}
function almadam(site) {
  const { f, rock, wood, body, cast, plan, distant } = site
  for (const [i, p] of plan.entries()) {
    const t = frame(f, p, (-Math.sign(p.x) * Math.PI) / 2, true)
    const w = p.hz,
      d = p.hx,
      h = height(p)
    shade(p, cast)
    if (p.part === 'fence') {
      rock.box(t, 0, (h - 0.29) / 2, 0, 2 * w, h + 0.29, 2 * d, 0xb99c74)
      if (distant) continue
      const n = Math.ceil(w * 2)
      for (let j = 0; j < n; j++)
        rock.box(
          t,
          w * ((2 * j + 1) / n - 1),
          h,
          0,
          (w * 2) / n - 0.012,
          0.101 + 0.08 * hash(i * 73 + j),
          d * 2 + 0.075,
          lime,
        )
      continue
    }
    const finish = plaster[i],
      ink = shutter[i],
      ruin = p.part === 'ruin'
    if (distant) {
      rock.box(t, 0, (h - 0.28) * 0.5, 0, w * 2, h + 0.28, d * 2, finish)
      if (!ruin)
        rock.box(
          t,
          0,
          h + 0.12,
          0.19,
          w * 2 + 0.45,
          0.34,
          d * 2 + 0.84,
          0xb89871,
        )
      for (const x of [-2.49, 0, 2.49])
        rock.box(t, x, 1.76, d, 1.36, 1.38, 0.09, x > 0 ? soot : ink)
      continue
    }
    // Actually cut the openings. A returned jamb catches low sunlight
    // and open shutters show the dark room behind them.
    const front = (x, y, width, high) =>
      rock.box(t, x, y, d - 0.172, width, high, 0.344, finish)
    rock.box(t, 0, -0.06, 0, 2 * w, 0.41, 2 * d, 0x927459)
    rock.box(t, 0, h * 0.5, -d + 0.174, 2 * w, h + 0.24, 0.348, finish)
    rock.box(t, 0, 1.45, -d + 0.356, 2 * w - 0.26, 2.84, 0.035, 0x604731)
    for (const side of [-1, 1]) {
      rock.box(
        t,
        side * (w - 0.178),
        h * 0.5,
        0,
        0.356,
        h + 0.22,
        d * 2 - 0.69,
        finish,
      )
      rock.box(t, side * (w + 0.018), 0.19, 0, 0.056, 0.62, d * 2, 0xa98c68)
      const end = (x, y, z) => t(side * z, y, -side * x)
      const offset = side * (1.55 - i * 0.55)
      rock.box(end, offset, 2.34, w + 0.026, 2.13, 0.68, 0.098, 0x977857)
      body.box(end, offset, 2.34, w + 0.081, 1.96, 0.55, 0.024, soot)
      for (let j = -4; j <= 4; j++)
        rock.box(
          end,
          offset + j * 0.224,
          2.34,
          w + 0.112,
          0.044,
          0.592,
          0.058,
          lime,
        )
      rock.box(end, offset, 2.72, w + 0.134, 2.34, 0.099, 0.394, finish)
      const x = side * 2.49
      front(side * 1.18, 1.18, 1.14, 2.58)
      front((side * (w + 3.23)) / 2, 1.18, w - 3.23, 2.58)
      front(x, 0.466, 1.48, 1.14)
      windowBay(site, t, x, d - 0.132, ink, ruin || side === 1)
    }
    front(0, (h + 2.47) / 2, 2 * w, h - 2.47)
    for (const s of [-1, 1])
      wood.box(t, s * 0.581, 1.23, d - 0.18, 0.087, 2.46, 0.29, timber)
    rock.box(t, 0, 2.51, d - 0.05, 1.54, 0.17, 0.54, lime)
    if (i === 1) {
      for (let j = -3; j <= 3; j++)
        wood.box(
          t,
          j * 0.159,
          1.245,
          d - 0.268,
          0.151,
          2.44,
          0.076,
          j % 2 ? ink : 0x537678,
        )
      body.box(t, 0, 1.47, d - 0.205, 1.16, 0.064, 0.081, 0x624331)
      body.rod(
        t(0.396, 1.42, d - 0.16),
        t(0.396, 1.42, d - 0.04),
        0.048,
        0x6d4828,
        9,
        0.064,
        true,
      )
    }
    // Shallow cantilever, limewashed drip edge, roof kerb and exposed
    // ceiling joists where a whole roof has fallen in.
    if (!ruin) {
      rock.box(
        t,
        0,
        h + 0.032,
        0.19,
        2 * w + 0.43,
        0.236,
        2 * d + 0.82,
        0xba9970,
      )
      rock.box(t, 0, h - 0.101, 0.19, 2 * w + 0.45, 0.072, 2 * d + 0.84, lime)
      for (const s of [-1, 1]) {
        rock.box(t, s * (w - 0.11), h + 0.292, 0, 0.21, 0.31, 2 * d, finish)
        rock.box(t, 0, h + 0.292, s * (d - 0.11), 2 * w, 0.31, 0.21, finish)
        rock.box(t, s * 1.657, 2.69, d + 0.22, 0.148, 0.37, 0.91, 0xa58460)
        body.box(t, s * 1.657, 2.675, d + 0.679, 0.115, 0.24, 0.03, ink)
      }
      rock.box(t, 0, 2.855, d + 0.29, 3.77, 0.165, 1.57, finish)
      for (let j = -3; j <= 3; j++)
        body.box(t, 0.368 * j, h - 0.45, d + 0.008, 0.226, 0.137, 0.021, soot)
      for (let j = 0; j < 4; j++) {
        const x = w - 1.1 - 0.45 * j
        body.rod(
          t(x, h + 0.14, -d + 1.17),
          t(x, h + 0.73 + hash(j) * 0.49, -d + 1.17),
          0.018,
          0x7c422d,
          5,
        )
      }
    } else {
      for (const x of [-3.79, -3.08, -1.6, 2.24, 3.57])
        wood.box(t, x, h + 0.04, 0, 0.141, 0.188, 2 * d + 0.3, 0x68432a)
    }
  }
}

// The fort's bays are built from tapered wall runs and eroded square
// corner towers. Recessed render, broken coping and exposed stone courses
// are baked into one masonry draw.
function mleiha({ plan, f, rock, body, wood, cast, distant }) {
  for (const [i, p] of plan.entries()) {
    const t = frame(f, p),
      w = p.hx,
      d = p.hz,
      h = height(p)
    const tower = p.part === 'tower',
      room = p.part === 'rooms'
    shade(p, cast)
    const taper = (x, y, z) =>
      t(x * (1 - (0.103 * y) / h), y, z * (1 - (0.103 * y) / h))
    const ink = adobe[i % 5]
    rock.box(taper, 0, (h - 0.24) * 0.5, 0, 2 * w, h + 0.24, 2 * d, ink)
    if (distant) {
      if (tower) {
        rock.box(t, 0, h + 0.17, 0, 1.84 * w, 0.42, 1.84 * d, ink)
        for (const a of [-1, 1])
          for (const b of [-1, 1])
            rock.box(t, a * 1.54, h + 0.49, b * 1.54, 0.76, 0.46, 0.76, ink)
      }
      continue
    }
    rock.box(taper, 0, 0.18, 0, 2 * w + 0.112, 0.82, 2 * d + 0.112, 0x896745)
    // Irregular cap stones and wind damage along each exposed face.
    for (let face = 0; face < 4; face++) {
      const a = (face * Math.PI) / 2
      const frameAt = frame(f, p, a)
      const width = face % 2 ? d : w,
        depth = face % 2 ? w : d
      if (!tower && width < depth) continue
      const faceAt = (x, y, z) =>
        frameAt(x, y, depth * (1 - (0.103 * y) / h) + z)
      const count = Math.ceil((2 * width) / (tower ? 0.67 : 0.82))
      const key = face * 41 + i * 177
      for (let j = 0; j < count; j++) {
        const u = (2 * j + 1) / count - 1
        const x = u * width
        const chipped = hash(j + key)
        if (!(tower && p.z > 0 && face === 0 && Math.abs(x) < 1.1))
          rock.box(
            faceAt,
            x,
            0.19 + 0.12 * chipped,
            0,
            (2 * width) / count - 0.023,
            0.52 + 0.21 * chipped,
            0.24,
            adobe[Math.floor(5 * hash(j + key + 4))],
          )
        if (room || width < 1) continue
        const v = tower ? (j % 2 ? 0.245 : 0.59) : 0.18 + 0.17 * chipped
        rock.box(
          faceAt,
          x * 0.872,
          h + 0.5 * v - 0.042,
          -0.142,
          (1.74 * width) / count - 0.014,
          v + 0.13 * chipped,
          0.402,
          ink,
        )
      }
      if (tower) {
        rock.box(faceAt, 0, h - 0.51, 0, width * 1.86, 0.206, 0.208, 0x91623b)
        for (let k = -2; k <= 2; k++) {
          const x = k * 0.724
          wood.rod(
            faceAt(x, h - 0.754, -0.182),
            faceAt(x, h - 0.754, 0.253),
            0.08,
            timber,
            7,
            0.071,
            true,
          )
        }
        for (let k = -1; k <= 1; k++) {
          const x = k * 1.014
          body.box(faceAt, x, h - 1.509, 0.014, 0.18, 0.716, 0.047, soot)
          rock.box(faceAt, x, h - 1.058, 0.003, 0.397, 0.135, 0.128, 0x96663d)
        }
      }
    }
    if (room) {
      for (const s of [-1, 1])
        rock.box(t, 0, h + 0.216, s * (d - 0.24), w * 1.78, 0.49, 0.412, ink)
      for (let j = -1; j <= 1; j++)
        rock.box(
          t,
          Math.sign(p.x) * (w - 0.366),
          h + 0.251,
          j * 2.89,
          0.48,
          0.567,
          2.78,
          ink,
        )
    }
  }
  if (distant) return
  // Recessed timber doors flank the central yard. Preserve the full
  // six-metre clear lane through the two breaks in the perimeter.
  for (const side of [-1, 1]) {
    const outer = frame(f, { x: side * 9, z: 9 })
    const door = (x, y, z) => outer(x, y, z - (2.12 * 0.103 * y) / 6.45)
    for (const s of [-1, 1]) {
      rock.box(door, s * 1.044, 1.35, 2.21, 0.276, 3.04, 0.46, 0xc09a69)
      body.rod(
        door(s * 0.134, 1.3, 2.17),
        door(s * 0.134, 1.3, 2.34),
        0.055,
        0xad8748,
        7,
        0.088,
        true,
      )
    }
    rock.box(door, 0, 2.867, 2.225, 2.58, 0.229, 0.56, 0xc7a06c)
    rock.box(outer, 0, 0.047, 2.379, 2.47, 0.26, 0.624, 0xa78158)
    body.box(door, 0, 1.42, 2.095, 1.98, 2.93, 0.101, soot)
    for (let i = -4; i <= 4; i++)
      wood.box(
        door,
        0.191 * i,
        1.28,
        2.152,
        0.182,
        2.54,
        0.113,
        i % 2 ? timber : 0x5d361b,
      )
    for (let j = 0; j < 3; j++)
      wood.box(door, 0, 0.38 + 1.01 * j, 2.21, 1.82, 0.122, 0.096, 0x56331e)
  }
}

function camelrock({ plan, f, rock, cast, distant }) {
  const rows = distant ? [0, 2, 7, 13, 15, 16] : levels.map((_, i) => i)
  const columns = distant ? sectors / 2 : sectors
  for (const p of plan) {
    const t = frame(f, p)
    const center = t(p.lean, height(p) * 2 + 0.22 + 0.133 * p.lean, 0)
    const base = rock.xyz.length / 3
    for (const j of rows) {
      for (let i = 0; i < sectors; i += sectors / columns) {
        const [x, y, z] = ledge(p, i, j)
        const u = y - 0.16 * (x + p.x) + 0.066 * z
        const tone = [
          0x967562, 0xa88b74, 0x987964, 0xb19a7f, 0xab8771, 0xad8969,
        ][Math.floor(Math.abs(1.22 * u)) % 6]
        const shade =
          (0.49 + 0.5 * Math.sqrt(levels[j])) *
          (hash(p.seed * 153 + i + 1262) < 0.18 ? 0.49 : 1) *
          (0.77 + 0.24 * hash(i * 31 + p.seed * 174 + j))
        const index = rock.v(t(x, y, z), tone, shade)
        if (j) {
          const next =
            i === sectors - sectors / columns ? index + 1 - columns : index + 1
          rock.join(index - columns, next - columns, next, index)
        }
      }
    }
    const cap = rock.v(center, 0xc6a083)
    const last = base + (rows.length - 1) * columns
    for (let i = 0; i < columns; i++)
      rock.ids.push(cap, last + i, last + ((i + 1) % columns))
    cast(p.x, p.z, 0.88 * (p.hx + p.hz) * 0.5, 2 * p.hy, 0, 1, p.hz * 0.49)
  }
  if (distant) return
  // Angular talus embedded on the perimeter. No concealed hull spanning
  // the open ground between fragments.
  for (let i = 0; i < 57; i++) {
    const a = (i * tau) / 57
    const x = (12 + hash(i * 18) * 5) * Math.cos(a),
      z = (5 + hash(i + 205) * 3.9) * Math.sin(a)
    const y = f.ground(x, z),
      r = 0.15 + 0.43 * hash(i + 139)
    const top = rock.v(f(x + 0.24 * r, y + r * 0.69, z), adobe[i % 5])
    for (let j = 0; j < 6; j++) {
      const q = (tau * j) / 6
      rock.v(
        f(x + r * Math.sin(q), y - 0.158, z + r * 0.78 * Math.cos(q)),
        0x815e44,
        0.61,
      )
      rock.ids.push(top, top + j + 1, top + 1 + ((j + 1) % 6))
    }
    if (r > 0.4) cast(x, z, r, 0.55 * r, 0, 0.6)
  }
}

export const sharjahArt = { almadam, camelrock, mleiha }
