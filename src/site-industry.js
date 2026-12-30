// Old exploration derrick and short-span transmission lines. Assemble
// indexed steelwork in world coordinates, with no live per-part objects.
import { steelwork } from './industrial-finish.js'
import { Batch, tau } from './expedition-art-mesh.js'
import { circuits, corners, droop } from './industrial-layout.js'

const zinc = 0x969487,
  pale = 0xd7ccb0,
  iron = 0x504b44,
  dark = 0x292b29
const oxide = 0x8a3725,
  red = 0xb14b32,
  brass = 0xd69c41,
  stone = 0xa4947d
const sides = [-1, 1]

// Slight bevel catches sunlight on the shoulders of the concrete piers.
// Keep a darker poured base below the sand line on all four sides.
function plinth(b, f, x, z, bottom, top, w, d = w) {
  const ring = (h, inset) =>
    corners.map(([a, c]) => f(x + a * (w - inset), h, z + c * (d - inset)))
  let lower = ring(bottom, 0)
  for (const [h, inset, ink] of [
    [top - 0.076, 0, stone],
    [top, 0.049, 0xc8b89b],
  ]) {
    const upper = ring(h, inset)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      b.face(lower[i], upper[i], upper[j], lower[j], ink)
    }
    lower = upper
  }
  b.face(lower[0], lower[3], lower[2], lower[1], stone)
}

// Four perimeter chords and a diagonal on each face. The foot of a
// transmission tower has four different elevations even on the same dune.
function truss(b, extra, f, rings, colors, continuous = false) {
  const point = (i, k) => {
    const [y, r] = rings[k],
      [x, z] = corners[i]
    return f(x * r, Array.isArray(y) ? y[i] : y, z * r)
  }
  // Share the four corners at every splice on the zinc uprights. Keep
  // the oil derrick's separate sections for its painted colour bands.
  if (continuous)
    for (let i = 0; i < 4; i++) {
      for (let k = 0; k < rings.length; k++) {
        const [x, y, z] = point(i, k),
          r = rings[k][2],
          color = colors[k % colors.length]
        const first = b.v([x + r, y, z], color)
        b.v([x, y, z - r], color)
        b.v([x - r, y, z], color)
        b.v([x, y, z + r], color)
        if (k)
          for (let j = 0; j < 4; j++) {
            const m = first + j,
              n = first + ((j + 1) % 4)
            b.join(m - 4, n - 4, n, m)
          }
      }
    }
  for (let k = 1; k < rings.length; k++) {
    const color = colors[(k - 1) % colors.length]
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      const a = point(i, k - 1),
        c = point(j, k - 1)
      const d = point(i, k),
        e = point(j, k)
      const gauge = rings[k - 1][2]
      if (!continuous) b.rod(a, d, gauge, color, 4, rings[k][2])
      b.rod(d, e, 0.052, color, 3)
      const flip = (k + i) % 2
      b.rod(flip ? a : c, flip ? e : d, 0.05, color, 3)
      extra.rod(flip ? c : a, flip ? d : e, 0.043, color, 3)
    }
  }
}

function warning(b, f, y, z) {
  const triangle = (size, offset, ink) => {
    b.ids.push(
      b.v(f(-size, y - size * 0.55, z + offset), ink),
      b.v(f(size, y - size * 0.55, z + offset), ink),
      b.v(f(0, y + size * 1.12, z + offset), ink),
    )
  }
  b.box(f, 0, y, z, 0.74, 0.63, 0.05, pale)
  triangle(0.31, 0.027, dark)
  triangle(0.256, 0.03, 0xffc327)
  const p = (x, h) => f(x, y + h, z + 0.036)
  b.face(
    p(0.011, 0.175),
    p(0.075, 0.175),
    p(-0.008, 0.015),
    p(-0.071, 0.015),
    dark,
  )
  b.face(
    p(-0.071, 0.015),
    p(0.069, 0.047),
    p(0.05, 0.005),
    p(-0.074, -0.018),
    dark,
  )
  b.ids.push(
    b.v(p(0.069, 0.047), dark),
    b.v(p(-0.027, 0.018), dark),
    b.v(p(-0.026, -0.112), dark),
  )
}

// A three-sided sweep shares every ring between consecutive spans of
// the curve. The endpoints and clamps use the very same arm coordinates.
function conductor(b, a, c, x, h) {
  // Eight intervals include the exact lowest point of the sag.
  const count = 8,
    radius = 0.043
  const left = a.f(x, a.rise + h, 0),
    right = c.f(x, c.rise + h, 0)
  for (let i = 0; i <= count; i++) {
    const t = i / count
    const y = left[1] + (right[1] - left[1]) * t - droop(t)
    const j = b.xyz.length / 3
    for (let k = 0; k < 3; k++) {
      const r = radius * Math.cos((k * tau) / 3)
      b.v(
        [
          left[0] + t * (right[0] - left[0]) + r * Math.cos(a.rotY),
          y + radius * Math.sin((k * tau) / 3),
          left[2] + t * (right[2] - left[2]) - r * Math.sin(a.rotY),
        ],
        0x68645d,
      )
      if (i) {
        const m = j + k,
          n = j + ((k + 1) % 3)
        b.join(m - 3, n - 3, n, m)
      }
    }
  }
}

// At driving distances, individual 5 cm lattice members break up into
// isolated pixels. Keep four tapered legs, two bays of bracing and all
// six arm tips, using the same surveyed ground and insulator positions.
function distantPylon(b, { f, rise, feet }) {
  // Crossed webs stand in for the lattice trapped between the four
  // chords. Even an end-on view keeps a continuous spine below the arms.
  for (const axis of [-1, 1])
    b.face(
      f(-0.76, rise + 4.57, -axis * 0.76),
      f(0.76, rise + 4.57, axis * 0.76),
      f(0.19, rise + 17.35, axis * 0.19),
      f(-0.19, rise + 17.35, -axis * 0.19),
      0x9f988a,
    )
  for (const [i, [x, z]] of corners.entries()) {
    const [u, v] = corners[(i + 1) % 4]
    const foot = feet[i]
    const edge = (r, y, w) => {
      const a = b.v(f(x * r + z * w, y, z * r - x * w), zinc)
      b.v(f(x * r - z * w, y, z * r + x * w), zinc)
      return a
    }
    const a = edge(1.36, foot.bottom, 0.245)
    const m = edge(0.62, rise + 8.65, 0.202)
    const t = edge(0.17, rise + 17.35, 0.148)
    b.join(a, a + 1, m + 1, m)
    b.join(m, m + 1, t + 1, t)
    for (const [r, y] of [
      [1.36, foot.top],
      [0.62, rise + 8.65],
    ])
      b.face(
        f(x * r, y - 0.21, z * r),
        f(x * r, y + 0.21, z * r),
        f(u * 0.97, rise + 4.78, v * 0.97),
        f(u * 0.97, rise + 4.36, v * 0.97),
        0xada797,
      )
  }
  for (const sign of sides)
    for (const [length, offset] of circuits) {
      const end = sign * length,
        y = rise + offset
      b.face(
        f(0, y - 0.19, 0),
        f(0, y + 1.18, 0),
        f(end, y + 0.17, 0),
        f(end, y - 0.17, 0),
        0x807b72,
      )
      b.ids.push(
        b.v(f(end, y - 1, 0), 0x62716b),
        b.v(f(end - 0.19, y, 0), 0x62716b),
        b.v(f(end + 0.19, y, 0), 0x62716b),
      )
    }
}

// Resolve only the outer pair of wires at middle distances.
// Keep the true sag, including where adjacent footings differ in height.
function distantSpan(b, a, c, x, h) {
  const p = a.f(x, a.rise + h, 0),
    q = c.f(x, c.rise + h, 0)
  for (let i = 0; i <= 4; i++) {
    const t = i / 4,
      u = p[0] + (q[0] - p[0]) * t,
      y = p[1] + (q[1] - p[1]) * t - droop(t),
      v = p[2] + (q[2] - p[2]) * t
    const j = b.v([u, y - 0.085, v], 0xb0a799)
    b.v([u, y + 0.085, v], 0xb0a799)
    if (i) b.join(j - 2, j - 1, j + 1, j)
  }
}

function lineDetail(geo, near, frames) {
  const { center, radius } = geo.boundingSphere
  let level = 0
  geo.setDrawRange(0, near)
  return (eye, focal = 460) => {
    // Use the nearest edge, keeping the entire span together. Two
    // thresholds prevent a flicker when rocking on a dune crest.
    const d2 = center.distanceToSquared(eye)
    const close = radius + Math.max(78, focal * 0.23)
    const far = radius + Math.max(156, focal * 0.47)
    const next =
      d2 < (close + (level === 0 ? 16 : 0)) ** 2
        ? 0
        : d2 < (far + (level < 2 ? 22 : 0)) ** 2
          ? 1
          : 2
    if (level === next) return
    level = next
    if (!level) geo.setDrawRange(0, near)
    else geo.setDrawRange(near, level === 1 ? geo.index.count - near : frames)
  }
}

function pylons({ plan, cast, add, standard, loc, floor }) {
  const b = new Batch(),
    finish = steelwork(standard, add, floor)
  for (const [i, p] of plan.entries()) {
    const { f, rise, feet } = p,
      trim = new Batch()
    for (const { x, z, bottom, top } of feet) {
      plinth(b, f, x, z, bottom, top, 0.35)
      trim.box(f, x, top + 0.035, z, 0.55, 0.07, 0.55, iron)
      trim.box(f, x, top + 0.127, z, 0.29, 0.15, 0.29, zinc)
      for (const a of sides)
        for (const c of sides)
          trim.rod(
            f(x + 0.203 * a, top + 0.05, z + 0.203 * c),
            f(x + 0.203 * a, top + 0.115, z + 0.203 * c),
            0.035,
            iron,
            4,
            0.035,
            true,
          )
      const world = f(x, 0, z)
      cast(world[0] - loc.x, world[2] - loc.z, 0.58, 2.48, 0, 0.99, 0.12)
    }
    const rings = [
      [feet.map((o) => o.top), 1.36, 0.126],
      [rise + 2.1, 1.19, 0.103],
      [rise + 4.57, 0.97, 0.09],
      [rise + 6.74, 0.78, 0.084],
      [rise + 8.65, 0.62, 0.081],
      [rise + 10.8, 0.53, 0.08],
      [rise + 13.33, 0.47, 0.076],
      [rise + 15.86, 0.39, 0.072],
      [rise + 17.35, 0.17, 0.061],
    ]
    truss(b, trim, f, rings, [0x817d74, 0x8c897f, zinc], true)
    cast(p.x, p.z, 1.6, rise + 17.35, 0, 0.48, 0.32)
    // Two strings of three phases and a single shield wire at the peak.
    for (const sign of sides) {
      for (const [level, [length, offset]] of circuits.entries()) {
        const y = rise + offset,
          end = sign * length
        const tip = f(end, y, 0)
        const [y0, r] = rings[5 + level],
          [y1, r1] = rings[6 + level]
        const r2 = r + (1.22 * (r1 - r)) / (y1 - y0)
        for (const side of sides) {
          const top = f(sign * r2, y + 1.22, side * r2)
          b.rod(f(sign * r, y, side * r), tip, 0.073, zinc, 4, 0.053)
          b.rod(top, tip, 0.058, zinc, 3, 0.041)
          trim.rod(
            f((end + sign * r) * 0.5, y, side * r * 0.5),
            top,
            0.035,
            zinc,
            3,
          )
        }
        b.rod(tip, f(end, y - 1, 0), 0.079, 0x396160, 5)
        for (let j = 0; j < 6; j++) {
          const h = y - 0.22 - j * 0.116
          trim.rod(
            f(end, h - 0.066, 0),
            f(end, h, 0),
            0.143,
            0x69958c,
            6,
            0.074,
          )
        }
        trim.box(f, end, y - 0.98, 0, 0.17, 0.12, 0.29, dark)
        if (i) conductor(b, plan[i - 1], p, end, offset - 1)
      }
    }
    if (i) conductor(b, plan[i - 1], p, 0, 17.35)
    b.box(f, 0, rise + 17.35, 0, 0.48, 0.12, 0.48, iron)
    // Mount the plate on the upper cross tie, clear of the sand.
    const signFrame = (x, y, z) => f(x, y, z + (rise + 2.1 - y) * 0.045)
    trim.box(f, 0, rise + 1.94, 1.21, 0.095, 0.45, 0.1, iron)
    warning(trim, signFrame, rise + 1.82, 1.286)
    finish(trim, 'Insulators and anchor plates', 44)
  }
  const near = b.ids.length
  for (const p of plan) distantPylon(b, p)
  const frames = b.ids.length - near
  const [width, offset] = circuits[1]
  for (let i = 1; i < plan.length; i++) {
    for (const side of sides)
      distantSpan(b, plan[i - 1], plan[i], side * width, offset - 1)
  }
  return lineDetail(finish(b, 'Transmission line').geometry, near, frames)
}

// A capped wellhead: stepped flanges, a cross valve, connected handwheels
// and recessed top plate. The three satellite wells remain light contacts.
function valve(b, trim, f, y) {
  const axle = (h, k, r, ink) =>
    b.rod(f(0, y + h, 0), f(0, y + k, 0), r, ink, 10, r, true)
  axle(0, 1.47, 0.183, 0x415c57)
  for (const h of [0.08, 0.52, 1.22, 1.43])
    axle(h, h + 0.106, 0.29, h === 1.43 ? oxide : iron)
  b.box(f, 0, y + 0.9, 0, 0.51, 0.46, 0.45, 0x466962)
  b.rod(f(-0.66, y + 0.9, 0), f(0.66, y + 0.9, 0), 0.101, iron, 8, 0.101, true)
  for (const side of sides) {
    const pt = (d, r = 0, a = 0) =>
      f(side * d, y + 0.9 + r * Math.cos(a), r * Math.sin(a))
    b.rod(pt(0.275), pt(0.386), 0.176, 0x58746a, 8, 0.176, true)
    b.rod(pt(0.42), pt(0.595), 0.067, brass, 7)
    for (let i = 0; i < 12; i++) {
      const a = (i * tau) / 12
      trim.rod(pt(0.62, 0.232, a), pt(0.62, 0.232, a + tau / 12), 0.033, red, 5)
      if (i % 3 === 0) trim.rod(pt(0.62), pt(0.62, 0.232, a), 0.022, oxide, 4)
    }
  }
  for (let i = 0; i < 8; i++) {
    const x = 0.233 * Math.sin((i * tau) / 8),
      z = 0.233 * Math.cos((i * tau) / 8)
    trim.rod(f(x, y + 1.52, z), f(x, y + 1.595, z), 0.035, zinc, 6, 0.035, true)
  }
  trim.rod(f(0, y + 1.54, 0), f(0, y + 1.56, 0), 0.142, iron, 10, 0.142, true)
}

function guard(b, f, y, r) {
  for (let k = 0; k < 4; k++) {
    const [x, z] = corners[k],
      [u, v] = corners[(k + 1) % 4]
    for (const h of [0.41, 0.87])
      b.rod(f(x * r, y + h, z * r), f(u * r, y + h, v * r), 0.034, brass, 4)
    const n = Math.ceil(r * 1.4)
    for (let i = 0; i < n; i++) {
      const a = r * (x + (i * (u - x)) / n),
        c = r * (z + (i * (v - z)) / n)
      b.rod(f(a, y, c), f(a, y + 0.88, c), 0.041, brass, 4)
    }
  }
}

function derrick(b, trim, f, y) {
  const frame = [
    [y, 2.1, 0.164],
    [y + 3.22, 2.1, 0.15],
  ]
  truss(b, trim, f, frame, [iron])
  for (const [x, z] of corners) {
    b.box(f, x * 2.1, y + 0.162, z * 2.1, 0.48, 0.326, 0.48, iron)
    trim.box(f, x * 2.1, y + 0.61, z * 2.1, 0.316, 0.45, 0.316, brass)
    trim.box(f, x * 2.1, y + 0.94, z * 2.1, 0.297, 0.178, 0.297, red)
  }
  valve(b, trim, f, y)
  const deck = y + 3.31,
    high = y + 17.55
  b.box(f, 0, deck - 0.145, 0, 4.8, 0.29, 4.8, oxide)
  guard(b, f, deck, 2.31)
  for (const sign of sides) {
    trim.box(f, sign * 2.405, deck - 0.12, 0, 0.028, 0.084, 4.8, pale)
    trim.box(f, 0, deck - 0.12, sign * 2.405, 4.8, 0.084, 0.028, pale)
  }
  const panels = []
  for (let i = 0; i < 8; i++)
    panels.push([
      deck + ((high - deck) * i) / 7,
      1.73 - i * 0.166,
      0.123 - 0.007 * i,
    ])
  truss(b, trim, f, panels, [oxide, red, pale, oxide, red, pale, oxide])
  // The ladder lies just outside the truss and terminates on the rail.
  const edge = (h) => 1.73 - ((h - deck) * 1.162) / (high - deck) + 0.124
  for (const s of sides) {
    b.rod(
      f(0.289 * s, deck, edge(deck)),
      f(0.289 * s, high, edge(high)),
      0.045,
      iron,
      5,
    )
    for (let j = 0; j <= 7; j++) {
      const h = panels[j][0]
      trim.rod(
        f(0.289 * s, h, edge(h)),
        f(0.289 * s, h, edge(h) - 0.15),
        0.03,
        iron,
        4,
      )
    }
  }
  for (let h = deck + 0.24; h < high; h += 0.382)
    trim.rod(f(-0.29, h, edge(h)), f(0.29, h, edge(h)), 0.025, zinc, 4)
  // Drawworks, paired hoist lines and the suspended travelling block.
  b.box(f, 0, high, 0, 1.86, 0.19, 1.86, oxide)
  guard(trim, f, high + 0.08, 0.86)
  for (const sign of sides) {
    const z = 0.265 * sign
    b.rod(
      f(-0.15, high + 0.47, z),
      f(0.15, high + 0.47, z),
      0.384,
      iron,
      12,
      0.384,
      true,
    )
    trim.rod(
      f(-0.166, high + 0.47, z),
      f(0.166, high + 0.47, z),
      0.219,
      brass,
      10,
      0.219,
      true,
    )
    b.rod(f(sign * 0.2, deck + 2.96, z), f(sign * 0.2, high, z), 0.033, dark, 4)
    trim.rod(
      f(sign * 0.2, deck + 2.96, -z),
      f(sign * 0.2, high, -z),
      0.028,
      dark,
      4,
    )
    b.box(f, sign * 0.205, high + 0.273, 0, 0.067, 0.42, 1.2, red)
  }
  b.rod(
    f(-0.31, high + 0.47, 0),
    f(0.31, high + 0.47, 0),
    0.079,
    iron,
    7,
    0.079,
    true,
  )
  b.box(f, 0, deck + 2.85, 0, 0.59, 0.78, 0.74, brass)
  b.box(f, 0, deck + 2.74, 0, 0.62, 0.154, 0.77, dark)
  b.rod(f(0, deck, 0), f(0, deck + 2.53, 0), 0.099, zinc, 8)
  b.rod(f(0, deck, 0), f(0, deck + 0.48, 0), 0.47, iron, 10, 0.41, true)
  trim.rod(
    f(-0.85, deck + 0.54, -0.47),
    f(0.85, deck + 0.54, -0.47),
    0.43,
    oxide,
    12,
    0.43,
    true,
  )
  for (const x of [-0.86, 0.86])
    trim.box(f, x, deck + 0.42, -0.47, 0.12, 0.84, 0.89, iron)
  // An access ladder stays inside the concrete pad and the contact hull.
  for (const s of sides)
    b.rod(f(0.32 * s, y, 2.326), f(0.32 * s, deck, 2.326), 0.054, brass, 5)
  for (let h = 0.3; h < 3.31; h += 0.343)
    trim.rod(f(-0.32, y + h, 2.326), f(0.32, y + h, 2.326), 0.04, iron, 4)
}

// Corrugated generator shelter with a shaded access panel, louvres and
// a silenced exhaust. Its slab follows the same survey as the rigid body.
function shelter(b, trim, f, y) {
  // Folded ribs run into the roof and the raised sill at each end.
  function seam(a, c, m) {
    const p = (point, h) => f(point[0], y + h, point[1])
    trim.face(p(a, 0.23), p(m, 0.23), p(m, 2), p(a, 2), 0xb3a07e)
    trim.face(p(m, 0.23), p(c, 0.23), p(c, 2), p(m, 2), 0xc7ad80)
  }
  b.box(f, 0, y + 1, 0, 2.79, 2, 3.58, 0xa38d64)
  b.box(f, 0, y + 0.137, 0, 2.9, 0.245, 3.67, iron)
  b.box(f, 0, y + 2.067, 0, 3, 0.153, 3.8, 0xb04825)
  for (const sign of sides) {
    for (const s of sides)
      b.box(f, 1.374 * sign, y + 1, 1.773 * s, 0.137, 2, 0.137, oxide)
    for (let j = -8; j <= 8; j++) {
      const z = j * 0.194
      seam([sign * 1.39, z - 0.046], [sign * 1.39, z + 0.046], [sign * 1.43, z])
    }
    b.box(f, 1.454 * sign, y + 1.25, -0.42, 0.094, 1, 1.58, iron)
    b.box(f, 1.51 * sign, y + 1.25, -0.42, 0.033, 0.926, 1.47, dark)
    for (let j = 0; j < 8; j++)
      trim.box(
        f,
        1.54 * sign,
        y + 0.831 + 0.115 * j,
        -0.42,
        0.067,
        0.048,
        1.42,
        zinc,
      )
    b.box(f, 0, y + 1.103, 1.805 * sign, 1.2, 1.76, 0.08, iron)
    b.box(f, 0, y + 1.103, 1.855 * sign, 1.057, 1.669, 0.04, 0x455a55)
    trim.box(f, 0, y + 1.5, 1.888 * sign, 0.8, 0.53, 0.05, dark)
    trim.box(f, 0, y + 1.52, 1.92 * sign, 0.69, 0.39, 0.028, 0x26383c)
    trim.box(f, 0.356 * sign, y + 0.95, 1.92 * sign, 0.107, 0.263, 0.085, brass)
    trim.box(f, 0, y + 1.784, 1.95 * sign, 0.979, 0.057, 0.21, zinc)
    for (const h of [0.49, 0.96, 1.65])
      trim.box(f, -0.53 * sign, y + h, 1.895 * sign, 0.094, 0.157, 0.11, iron)
    for (const a of sides)
      for (let j = 0; j < 5; j++) {
        const x = a * (0.698 + j * 0.14)
        seam(
          [x - 0.039, sign * 1.787],
          [x + 0.039, sign * 1.787],
          [x, sign * 1.831],
        )
      }
    for (let j = 0; j < 7; j++)
      trim.box(
        f,
        0,
        y + 0.425 + 0.076 * j,
        sign * 1.885,
        0.501,
        0.034,
        0.043,
        0x26302e,
      )
    for (const a of sides)
      trim.box(f, sign * 1.492, y + 1.205, a * 1.425, 0.07, 0.147, 0.454, brass)
  }
  b.rod(f(0.91, y + 2.08, -1.18), f(0.91, y + 3.18, -1.18), 0.083, iron, 9)
  b.rod(
    f(0.91, y + 2.22, -1.18),
    f(0.91, y + 2.83, -1.18),
    0.19,
    zinc,
    10,
    0.19,
    true,
  )
  b.rod(
    f(0.91, y + 3.15, -1.18),
    f(0.91, y + 3.23, -1.18),
    0.172,
    dark,
    9,
    0.02,
    true,
  )
}

function pipeRack(b, trim, f, { top, bottom }) {
  // Supports run perpendicular to the pipes. Two packed tiers rest on
  // hardwood skids. Recessed bores and collars read even in silhouette.
  for (const s of sides) {
    plinth(b, f, s * 1.99, 0, bottom, top, 0.23, 2.28)
    b.box(f, s * 1.99, top + 0.09, 0, 0.41, 0.18, 4.48, 0x594330)
    for (const q of sides)
      b.box(f, s * 1.99, top + 0.523, q * 2.117, 0.19, 1.046, 0.18, oxide)
  }
  for (let row = 0; row < 2; row++)
    for (let j = 0; j < 10 - row; j++) {
      const h = top + 0.38 + row * 0.2 * Math.sqrt(3),
        z = (j - 4.5 + row * 0.5) * 0.4
      const end = 2.81 - 0.029 * ((row + j) % 3)
      b.rod(f(-end, h, z), f(end, h, z), 0.2, j % 3 ? iron : 0x75604d, 12, 0.2)
      for (const sign of sides) {
        // Roll the painted collar into the bore, with a dark recessed
        // end instead of a pair of discs on the same plane.
        const collar = j % 4 ? oxide : brass
        const point = (t, r, k) =>
          f(
            sign * (end + t),
            h + r * Math.cos((tau * k) / 12),
            z + r * Math.sin((tau * k) / 12),
          )
        const first = trim.xyz.length / 3
        for (let k = 0; k < 12; k++) {
          const j = first + 4 * k,
            n = first + 4 * ((k + 1) % 12)
          trim.v(point(-0.127, 0.206, k), collar, 0.68)
          trim.v(point(0.016, 0.206, k), collar)
          trim.v(point(0.016, 0.16, k), 0x695344)
          trim.v(point(-0.255, 0.155, k), 0x0e0e0c)
          for (let u = 0; u < 3; u++)
            trim.join(j + u, n + u, n + u + 1, j + u + 1)
          if (k > 0 && k < 11) trim.ids.push(first + 3, j + 3, n + 3)
        }
      }
    }
}

function oilwell({ plan, cast, add, standard, floor }) {
  const b = new Batch(),
    trim = new Batch(),
    finish = steelwork(standard, add, floor)
  for (const [i, p] of plan.entries()) {
    const {
      f,
      pad: { bottom, top },
      x,
      z,
    } = p
    const w = p.hx ?? 0.76,
      d = p.hz ?? 0.76
    if (i !== 2) plinth(b, f, 0, 0, bottom, top, w, d)
    if (i === 0) {
      derrick(b, trim, f, top)
      cast(x, z, 3.34, 3.46, 0, 1, 2.8)
      cast(x, z, 1.91, top + 18.32, 3.46, 0.59, 0.58)
    } else if (i === 1) {
      shelter(b, trim, f, top)
      cast(x, z, 2.51, top + 2.15, 0, 1, 1.9)
    } else if (i === 2) {
      pipeRack(b, trim, f, p.pad)
      for (const u of [-1.68, 0, 1.68])
        cast(
          x + u * Math.cos(p.rotY),
          z - u * Math.sin(p.rotY),
          1.97,
          top + 1,
          0,
          0.95,
          1.91,
        )
    } else {
      const fittings = new Batch()
      valve(b, fittings, f, top)
      for (const s of sides)
        for (const t of sides) {
          b.rod(
            f(0.63 * s, top, 0.63 * t),
            f(0.63 * s, top + 0.66, 0.63 * t),
            0.052,
            pale,
            5,
            0.052,
            true,
          )
          fittings.rod(
            f(0.63 * s, top + 0.36, 0.63 * t),
            f(0.63 * s, top + 0.56, 0.63 * t),
            0.058,
            red,
            5,
          )
        }
      finish(fittings, 'Capped well fittings', 34)
      cast(x, z, 1.22, top + 1.6, 0, 1, 0.31)
    }
  }
  finish(b, 'Exploration derrick')
  finish(trim, 'Drilling equipment', 64)
}

export const infrastructure = { pylons, oilwell }
