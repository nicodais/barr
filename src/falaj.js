import { hash, tau } from './expedition-art-mesh.js'

// The buried channel at Mleiha and the old one in Liwa share the map's
// two long wall contacts and three circular shaft contacts, in metres.
const shafts = [-9.2, -1.5, 6.4]
const lime = [0xb99977, 0xac8b68, 0xb49777, 0x977353, 0xb79872, 0xc1a886]
const stone = (i) => lime[Math.floor(hash(i) * lime.length)]
const timber = 0x69422a,
  fibre = 0xb18a5a

// Bake alternating slip faces into the existing untextured batch. The
// narrow, curved crests cross the channel at a slight angle. Pin the
// end rows so the fill stays inside the masonry.
function silt(f, body, z, length, steps, shaft) {
  const across = shaft ? 7 : 4
  const stride = across + 1
  for (let i = 0; i <= steps; i++) {
    const v = (2 * i) / steps - 1
    const width = shaft ? Math.sqrt(1.22 ** 2 - (length * v) ** 2) : 0.604
    for (let j = 0; j <= across; j++) {
      const u = (2 * j) / across - 1
      const x = u * width
      const crest = i % 2
      const bend =
        (0.14 + 0.045 * Math.cos(z + v * length)) * x +
        0.04 * x * x +
        0.012 * hash(i * 41 + j)
      const w = v * length + Math.min(1, (1 - Math.abs(v)) * 3) * bend
      const t = z + w
      const edge = shaft ? Math.hypot(x, w) / 1.22 : Math.abs(u)
      const bank = 0.5 + 0.5 * Math.sin(t * 1.19)
      const h = shaft
        ? 0.206 + 0.126 * x + 0.043 * Math.cos(t * 3 + x)
        : 0.046 + bank * (0.21 + 0.16 * x * Math.cos(t * 0.49))
      const height = h + 0.018 * crest + 0.018 * hash(i * 127 + j)
      const y =
        f.ground(x, t) +
        (shaft
          ? height
          : height * (1 - 0.43 * edge ** 4) * Math.min(1, i, steps - i))
      const light =
        (1 - 0.51 * edge ** 2) *
        (0.77 + 0.145 * crest + 0.14 * hash(i * 21 + j))
      const k = body.v(f(x, y, t), 0xc78154, light)
      if (i && j) body.join(k - stride - 1, k - 1, k, k - stride)
    }
  }
}

// Stop the channel at the mouths. Leave a band of shaded, silted floor
// between the walls. Its edges tuck under the lowest course of stone.
function channel({ f, rock, body, cast }, from, to, buried) {
  const at = (x, h, z) => f(x, f.ground(x, z) + h, z)
  const sections = Math.ceil(to - from)
  // Loose infill has no limestone grain. The uneven bank migrates
  // between the sides of the flume, catching light above the wall.
  if (buried)
    silt(f, body, (from + to) / 2, (to - from) / 2, sections * 5, false)
  else
    for (let i = 0; i <= sections; i++) {
      const z = from + ((to - from) * i) / sections
      for (let j = -2; j <= 2; j++) {
        const x = j * 0.302
        const h = 0.063 - Math.abs(x) * 0.048
        const light =
          (0.92 - 0.56 * Math.abs(x)) * (0.89 + 0.11 * hash(i * 91 + j))
        const v = rock.v(at(x, h, z), 0x72543c, light)
        if (i && j > -2) rock.join(v - 6, v - 1, v, v - 5)
      }
    }
  for (const side of [-1, 1]) {
    for (let row = 0; row < 3; row++) {
      let z = from,
        j = 0
      while (z < to) {
        const seed = 113 * sections + 97 * row + 54 * side + j++ * 27
        let end = z + 0.63 + 0.54 * hash(seed)
        if (to - end < 0.38) end = to
        const middle = (z + end) * 0.5
        const erosion = Math.min(1, Math.max(0, (Math.abs(middle) - 17) / 6))
        const omit =
          row === 2 && hash(seed + 2) < (buried ? 0.65 : 0.26) + erosion
        if (!omit) {
          const lo = row === 0 ? -0.3 : 0.185 * row - 0.052
          const hi = (row + 1) * 0.185
          const wear = 0.036 * hash(seed + 5)
          // Local x goes from the outside of the left wall to the
          // channel, or from the channel to the outside on the right.
          const p = (u, v, w) =>
            at(
              side * 0.78 + u,
              (v - wear * w) * (1 - 0.53 * erosion) * (buried ? 0.8 : 1),
              z + w * (end - z),
            )
          const r =
            0.273 - 0.012 * row + (row === 2 ? 0.015 * hash(seed + 4) : 0)
          const a = p(-r, lo, 0),
            b = p(r, lo, 0),
            c = p(r, lo, 1),
            d = p(-r, lo, 1)
          const A = p(-r, hi - 0.03, 0),
            B = p(r, hi - 0.03, 0),
            C = p(r, hi - 0.03, 1),
            D = p(-r, hi - 0.03, 1)
          const e = p(-r + 0.024, hi, 0.017),
            h = p(-r + 0.024, hi, 0.974),
            k = p(r - 0.024, hi, 0.974),
            l = p(r - 0.024, hi, 0.017)
          const ink = stone(seed + 6),
            shade = 0.59 + 0.145 * row
          rock.face(a, d, D, A, ink, shade * (side === 1 ? 0.72 : 1))
          rock.face(b, B, C, c, ink, shade * (side === -1 ? 0.72 : 1))
          // Only the broken top course has exposed block ends.
          if (row === 2 || z === from) rock.face(a, A, B, b, ink, 0.63)
          if (row === 2 || end === to) rock.face(d, c, C, D, ink, 0.65)
          rock.face(A, D, h, e, ink, 0.84)
          rock.face(B, l, k, C, ink, 0.86)
          rock.face(A, e, l, B, ink, 0.59)
          rock.face(D, C, k, h, ink, 0.71)
          rock.face(e, h, k, l, ink, 0.97)
          if (!row) cast(0.78 * side, middle, 0.49, buried ? 0.31 : 0.47)
        }
        z = end
      }
    }
  }
}

// True radial wedges with staggered joints. The base follows each corner
// of the terrain while the coping levels out for the winch and covers.
function shaft({ f, rock, body, cast }, z, rows, buried) {
  const ground = (a, r) => f.ground(r * Math.sin(a), z + r * Math.cos(a))
  const pt = (a, y, r) => f(r * Math.sin(a), y, z + r * Math.cos(a))
  const cap = f.ground(0, z) + rows * 0.236
  for (let j = 0; j < rows; j++) {
    const n = 15 + (j % 2)
    const joint = (i) =>
      ((i + j * 0.39 + 0.27 * hash((i % n) + 193 * j + 73 * rows)) * tau) / n
    const top = j === rows - 1
    for (let i = 0; i < n; i++) {
      const a = joint(i),
        b = joint(i + 1),
        seed = 97 * i + 83 * j + Math.floor(z * 53)
      const r = top ? 1.708 : 1.668 - 0.016 * j
      const ri = top ? 1.056 : 1.14
      const stoneAt = (angle, t, radius, chip = 0) => {
        const height =
          t === 0 ? ground(angle, radius) - 0.28 : cap - (rows - t) * 0.236
        return pt(angle, height - chip, radius)
      }
      const A = stoneAt(a, j, r),
        B = stoneAt(b, j, r)
      const C = stoneAt(b, j, ri),
        D = stoneAt(a, j, ri)
      const chip = (k) => 0.035 + 0.026 * hash((k % n) * 79 + j * 23)
      const a0 = stoneAt(a, j + 1, r, chip(i)),
        b0 = stoneAt(b, j + 1, r, chip(i + 1))
      const a1 = stoneAt(a + 0.008, j + 1, r - 0.037),
        b1 = stoneAt(b - 0.012, j + 1, r - 0.044)
      const c1 = stoneAt(b - 0.013, j + 1, ri + 0.02),
        d1 = stoneAt(a + 0.01, j + 1, ri + 0.02)
      const c0 = stoneAt(b, j + 1, ri, 0.024),
        d0 = stoneAt(a, j + 1, ri, 0.024)
      const ink = stone(seed + 3),
        light = 0.51 + 0.14 * j
      rock.face(A, B, b0, a0, ink, light)
      rock.face(C, D, d0, c0, ink, light * (top ? 0.77 : 0.44))
      rock.face(a0, b0, b1, a1, ink, 0.96)
      rock.face(a1, b1, c1, d1, ink, 0.91)
      rock.face(d1, c1, c0, d0, ink, 0.65)
      rock.face(a0, a1, d1, d0, ink, 0.55)
      rock.face(b0, c0, c1, b1, ink, 0.58)
      if (top) rock.face(D, C, B, A, ink, 0.34)
    }
  }
  // Recess the opening with radial falloff, or bank sand up the lee
  // side of the disused shaft. No hole is cut in the physics surface.
  if (buried) silt(f, body, z, 1.165, 18, true)
  else {
    const fill = 0x382a23,
      center = body.v(f(0, f.ground(0, z) + 0.05, z), fill, 0.12)
    for (let i = 0; i < 20; i++) {
      const a = (tau * i) / 20
      body.v(pt(a, ground(a, 1.22) + 0.075, 1.22), fill, 0.43)
      body.ids.push(center, center + 1 + i, center + 1 + ((i + 1) % 20))
    }

    // Recessed inlets beneath pale lintels show the line of flow
    // through the headworks without changing the driving contacts.
    for (const s of [-1, 1]) {
      const p = (x, h, w) => f(x, f.ground(0, z) + h, z + s * w)
      body.face(
        p(-0.48, -0.05, 1.674),
        p(0.48, -0.05, 1.674),
        p(0.48, 0.358, 1.674),
        p(-0.48, 0.358, 1.674),
        0x31241b,
        0.32,
      )
      rock.box(
        f,
        0,
        f.ground(0, z) + 0.412,
        z + s * 1.715,
        1.246,
        0.146,
        0.344,
        0xa68869,
      )
    }
  }
  cast(0, z, 1.67, 0.236 * rows)
  return cap
}

// Only the middle access has lifting gear. The old pivot holes, forked
// timber and worn rope remain on the buried channel where the spindle is lost.
function windlass({ f, wood, body, cast }, z, y, buried) {
  const p = (x, h, w) => f(x, y + h, z + w)
  for (const s of [-1, 1]) {
    const x = 1.39 * s
    const high = buried ? (s === 1 ? 0.66 : 0.29) : 1.68
    wood.rod(p(x, -0.1, 0), p(x, high, 0.012), 0.113, timber, 9, 0.088, true)
    cast(x, z, 0.135, high + y - f.ground(x, z))
    for (const d of [-1, 1]) {
      const end = buried ? 0.22 : 1.18
      wood.rod(
        p(x * 0.84, -0.05, d * 0.77),
        p(x, end, 0),
        0.063,
        0x805638,
        7,
        0.047,
      )
    }
    for (let j = 0; j < 3; j++) {
      const h = high - 0.178 + 0.042 * j
      body.rod(p(x, h, 0.01), p(x, h + 0.035, 0.01), 0.102, fibre, 9)
    }
    if (!buried)
      body.rod(
        p(x - 0.146, 1.4, 0),
        p(x + 0.146, 1.4, 0),
        0.147,
        0x483628,
        12,
        0.147,
        true,
      )
  }
  if (buried) return
  const axis = (x, h = 0, w = 0) => p(x, 1.4 + h, w)
  wood.rod(axis(-1.667), axis(1.66), 0.112, 0x543521, 12, 0.107, true)
  for (const s of [-1, 1]) {
    const x = s * 0.236
    wood.rod(axis(x), axis(x + s * 0.058), 0.196, timber, 14, 0.19, true)
  }
  for (let k = -5; k <= 5; k++) {
    const x = 0.042 * k
    body.rod(
      axis(x - 0.02),
      axis(x + 0.02),
      0.139,
      k % 2 ? fibre : 0xc3a170,
      12,
      0.145,
    )
  }
  // Hand crank, retaining pin and suspended pail with an open throat.
  wood.rod(
    axis(-1.6),
    axis(-1.6, -0.34, -0.21),
    0.056,
    0x4d3424,
    7,
    0.044,
    true,
  )
  wood.rod(
    axis(-1.6, -0.34, -0.21),
    axis(-1.86, -0.34, -0.21),
    0.044,
    0x905e37,
    8,
    0.046,
    true,
  )
  body.rod(
    axis(-1.6, 0.16, 0.08),
    axis(-1.6, -0.1, -0.05),
    0.02,
    0x372922,
    6,
    0.019,
    true,
  )
  body.rod(axis(-0.166, 0, 0.14), p(-0.166, 0.39, 0.14), 0.017, fibre, 6)
  const bucket = (x, h) => p(x - 0.166, h, 0.14)
  for (const s of [-1, 1])
    body.rod(bucket(0.18 * s, 0.165), bucket(0, 0.41), 0.013, 0x372a20, 5)
  body.rod(bucket(0, -0.19), bucket(0, 0.175), 0.147, 0x70492d, 14, 0.195)
  body.rod(bucket(0, 0.11), bucket(0, 0.114), 0.181, 0x221d18, 14, 0.182, true)
  for (const h of [-0.144, 0.133])
    body.rod(bucket(0, h), bucket(0, h + 0.028), 0.18 + 0.14 * h, 0x403229, 14)
  for (let j = -3; j <= 3; j++) cast(j * 0.44, z, 0.18, 2.48, 2.21, 0.81)
}

function cover({ f, wood, body, cast }, z, y, broken) {
  // Span the opening with split palm planks seated on the cap. Two
  // crosspieces with iron dogs hold the surviving boards together.
  const n = broken ? 4 : 9
  for (let i = 0; i < n; i++) {
    const x = (i - 4) * 0.243
    const length = 2 * Math.sqrt(1.465 ** 2 - x * x) + 0.12 * hash(i)
    wood.box(
      f,
      x,
      y + 0.048,
      z + 0.07 * (hash(i + 14) - 0.5),
      0.235,
      0.106,
      length,
      i % 3 === 0 ? 0x7c5334 : 0x8b6447,
    )
  }
  for (const s of [-1, 1]) {
    const a = -0.969,
      b = (n - 5) * 0.243
    wood.box(
      f,
      (a + b) / 2,
      y + 0.14,
      z + s * 0.79,
      b - a + 0.15,
      0.081,
      0.117,
      0x67452b,
    )
    for (const x of [a, b])
      body.rod(
        f(x, y + 0.16, z + s * 0.79),
        f(x, y + 0.193, z + s * 0.79),
        0.025,
        0x30291d,
        6,
        0.026,
        true,
      )
    const x = (a + b) / 2,
      w = z + s * 0.79
    const surface = y - f.ground(x, w)
    cast(x, w, 0.53, surface + 0.18, Math.max(0, surface), 0.72)
  }
}

export function waterway(site) {
  const { region } = site
  const buried = region === 'fossilrock'
  let last = -23
  for (const z of shafts) {
    channel(site, last, z - 1.19, buried)
    last = z + 1.19
    const rows = (z === 6.4 ? 3 : 4) - (buried ? 1 : 0)
    const cap = shaft(site, z, rows, buried)
    if (z === -1.5) windlass(site, z, cap, buried)
    else if (!buried || z < 0) cover(site, z, cap, buried || z > 0)
  }
  channel(site, last, 23, buried)
}
