import { spectators } from './expedition-art-camps.js'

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

export function serviceStop(s, b, f, cast) {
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
  spectators({ solid: b, cast: shadow }, at, s.count, s.seed)
  const top = at.ground(0, 1)
  const length = s.half * 2
  // Stone counter under the rail and a dark band along the serving ledge.
  b.box(at, 0, top + 0.32, 1, length, 0.97, 0.5, 0xba9063)
  b.box(at, 0, top + 0.83, 1, length + 0.1, 0.09, 0.61, 0x4a3125)
  b.box(at, 0, top + 0.69, 1.26, length, 0.083, 0.025, 0xdb7322)
  for (let i = 0; i < 5; i++) shadow(((i - 2) * length) / 5, 1, 0.33, 0.87)
  flag(b, at, shadow, -s.half + 0.06, 0.77, false)
}
