import { customersAt } from './karak-customers.js'

// Woven flying banners and service rails use the existing site batches.
// No object per customer and no work in the animation loop.
function flag(b, f, cast, x, z, cafe) {
  const h = f.ground(x, z)
  const ink = cafe ? 0x0bad9b : 0xff9c24
  b.rod(f(x, h - 0.18, z), f(x, h + 4.78, z), 0.061, 0x44372b, 6, 0.035, true)
  const point = (u, v) =>
    f(
      x + u * 0.98,
      h + 4.7 - v * 2.34 - 0.22 * u * u,
      z + 0.11 * Math.sin(u * 4.1 + v * 0.88),
    )
  for (let col = 0; col < 6; col++) {
    const a = col / 6,
      d = (col + 1) / 6
    const stripe = (y, t, color) =>
      b.face(
        point(a, y(a)),
        point(a, t(a)),
        point(d, t(d)),
        point(d, y(d)),
        color,
        1 - 0.17 * Math.sin(a * 4),
      )
    const bands = [
      () => 0,
      () => 0.054,
      () => 0.41,
      (u) => 0.53 + 0.16 * (1 - Math.abs(2 * u - 1)),
      (u) => 0.62 + 0.16 * (1 - Math.abs(2 * u - 1)),
      () => 0.91,
      () => 1,
    ]
    const fabric = [0xf7e7c3, ink, 0x34241c, 0xfff0c9, 0x34241c, ink]
    for (let i = 0; i < fabric.length; i++)
      stripe(bands[i], bands[i + 1], fabric[i])
  }
  cast(x, z, 0.09, 4.72)
}

export function serviceStop(loc, b, fine, f, cast) {
  const s = loc.service
  if (s.cafe) {
    const pole = s.contacts[0]
    flag(b, f, cast, pole.x, pole.z, true)
    return
  }
  const X = (x, z) => s.x + x * s.cos + z * s.sin
  const Z = (x, z) => s.z + z * s.cos - x * s.sin
  const at = (x, y, z) => f(X(x, z), y, Z(x, z))
  at.ground = (x, z) => f.ground(X(x, z), Z(x, z))
  const shadow = (x, z, ...rest) => cast(X(x, z), Z(x, z), ...rest)
  customersAt(loc.id, s, b, fine, at, shadow)
  const top = at.ground(0, 1)
  const length = s.half * 2
  // Keep the service top level and run the plinth down to the lowest
  // corner, even on the angled approaches to the fort and the ridge.
  let low = top
  for (const side of [-1, 1])
    for (const z of [0.748, 1.252])
      low = Math.min(low, at.ground(side * s.half, z))
  const bottom = low - 0.15,
    high = top + 0.805
  b.box(at, 0, (bottom + high) * 0.5, 1, length, high - bottom, 0.5, 0x623a28)
  b.box(at, 0, top + 0.85, 1, length + 0.1, 0.09, 0.61, 0x382823)
  const edge = s.half - 0.128
  b.face(
    at(-edge, top + 0.13, 1.256),
    at(edge, top + 0.13, 1.256),
    at(edge, top + 0.787, 1.256),
    at(-edge, top + 0.787, 1.256),
    0xf3d4ad,
    1,
    [0.016, 0.484, 0.014, 0.482],
  )
  for (const start of [-1, 1]) {
    b.box(
      at,
      start * (s.half - 0.06),
      top + 0.41,
      1.246,
      0.112,
      0.81,
      0.082,
      0x85563a,
    )
    b.box(
      at,
      start * (s.half - 0.06),
      top + 0.69,
      1.25,
      0.119,
      0.072,
      0.09,
      0xd89954,
    )
  }
  // Stacked serving tray, paper cups and tea on the counter.
  const tray = 0.46
  fine.rod(
    at(tray, top + 0.895, 1),
    at(tray, top + 0.92, 1),
    0.238,
    0xb7814e,
    12,
    0.24,
    true,
  )
  for (let i = 0; i < s.count; i++) {
    const u = tray + ((i % 2) - 0.5) * 0.143,
      v = 0.93 + Math.floor(i / 2) * 0.136
    fine.rod(
      at(u, top + 0.92, v),
      at(u, top + 1.044, v),
      0.038,
      0xffebca,
      8,
      0.051,
      true,
    )
    fine.rod(
      at(u, top + 1.043, v),
      at(u, top + 1.047, v),
      0.043,
      0xad6129,
      8,
      0.043,
      true,
    )
  }
  for (const sign of [-1, 1])
    b.rod(
      at(sign * edge, top + 0.88, 1.236),
      at(sign * edge, top + 1.054, 1.236),
      0.043,
      0x302520,
      6,
    )
  b.rod(
    at(-edge, top + 1.048, 1.236),
    at(edge, top + 1.048, 1.236),
    0.024,
    0xca8d48,
    6,
    0.024,
    true,
  )
  for (let i = 0; i < 5; i++) shadow(((i - 2) * length) / 5, 1, 0.33, 0.87)
  flag(b, at, shadow, -s.half + 0.06, 0.77, false)
}
