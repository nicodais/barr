import { tau } from './expedition-art-mesh.js'

// Lahbab's ranger station uses the same two cylinders as its physical pad.
// The shaded gallery and aerials are above driving height. Keep the whole
// silhouette in two static draws and hide small hardware at a distance.
export function reservePost({ f, rock, body, fine, cast }) {
  const plaster = 0xdbc49c,
    buff = 0xb39065,
    fascia = 0xefe0bc,
    green = 0x3b574b,
    bronze = 0x624632,
    iron = 0x323736
  const ring = (b, y, h, r, color, top = r) =>
    b.rod(f(0, y, 0), f(0, y + h, 0), r, color, 36, top)
  const bay = (i) => {
    const a = (i * tau) / 12
    const c = Math.cos(a),
      s = Math.sin(a)
    return (x, y, z) => f(x * c + z * s, y, z * c - x * s)
  }
  // Recess six radial treads into a 20 degree notch so the steps never
  // protrude past the physical base. Carry the risers down into the sand.
  const edge = (i, y, r) =>
    f(Math.sin((i * tau) / 36) * r, y, Math.cos((i * tau) / 36) * r)
  // Separate the exposed horizontal faces so their normals don't smear
  // vertically up the concrete or create a bright seam along the shaft.
  function cap(y, r, color, up) {
    const c = body.v(f(0, y, 0), color, up ? 1 : 0.68)
    for (let i = 0; i < 36; i++) {
      const a = body.v(edge(i, y, r), color, up ? 1 : 0.68)
      const b = c + 1 + ((i + 1) % 36)
      if (up) body.ids.push(c, a, b)
      else body.ids.push(c, b, a)
    }
  }
  const radius = 5.36
  const landing = 3.98
  for (let i = 1; i < 35; i++) {
    const a = edge(i, 1.3, radius),
      b = edge(i + 1, 1.3, radius)
    const l = edge(i, 1.14, radius),
      r = edge(i + 1, 1.14, radius)
    rock.face(
      edge(i, -3.6, radius),
      edge(i + 1, -3.6, radius),
      r,
      l,
      0xa88766,
      0.89,
    )
    rock.face(l, r, b, a, plaster)
    rock.face(a, b, edge(i + 1, 1.3, 3.5), edge(i, 1.3, 3.5), buff)
  }
  rock.face(
    edge(-1, 1.3, landing),
    edge(1, 1.3, landing),
    edge(1, 1.3, 3.5),
    edge(-1, 1.3, 3.5),
    buff,
  )
  for (const s of [-1, 1]) {
    const side = (y, r) => edge(s, y, r)
    const near = s === 1 ? landing : radius,
      far = s === 1 ? radius : landing
    rock.face(
      side(-3.6, near),
      side(-3.6, far),
      side(1.3, far),
      side(1.3, near),
      buff,
      0.68,
    )
    fine.rod(side(1.05, radius), side(2.25, landing), 0.042, bronze)
    for (const [r, h] of [
      [radius, 1.05],
      [landing, 2.25],
    ])
      fine.rod(side(0, r), side(h, r), 0.037, bronze)
  }
  for (let i = 0; i <= 6; i++) {
    const r = radius - ((radius - landing) * i) / 6
    const y = (1.3 * (i + 1)) / 7
    const lower = i ? (1.3 * i) / 7 : -3.6
    const a = edge(-1, y, r),
      b = edge(1, y, r)
    rock.face(edge(-1, lower, r), edge(1, lower, r), b, a, buff, 0.76)
    if (i < 6) {
      const next = radius - ((radius - landing) * (i + 1)) / 6
      rock.face(a, b, edge(1, y, next), edge(-1, y, next), plaster)
    }
  }
  let foot = 1.29
  const taper = (y) => 3.63 - 0.009 * y
  // Flush bands above each floor. Share the same diameter on both
  // sides of a joint so the distant camera cannot see between them.
  for (const ceiling of [4.5, 7.58, 10.66, 13.74]) {
    ring(rock, foot, ceiling - foot, taper(foot), plaster, taper(ceiling))
    ring(rock, ceiling, 0.17, taper(ceiling), buff, taper(ceiling + 0.17))
    foot = ceiling + 0.17
  }
  ring(rock, foot, 14.02 - foot, taper(foot), plaster, 3.56)
  // Deep slot windows follow the internal stair up around the core.
  for (let i = 1; i < 12; i++) {
    const w = bay(i)
    const y = 2.8 + 0.92 * i,
      r = 3.63 - 0.009 * y
    body.box(w, 0, y, r, 0.49, 1.18, 0.105, bronze)
    body.box(w, 0, y, r + 0.057, 0.36, 1.08, 0.025, 0x233337)
    body.box(w, 0, y + 0.63, r + 0.12, 0.69, 0.105, 0.4, fascia)
    for (const dy of [-0.25, 0.09, 0.42])
      fine.box(w, 0, y + dy, r + 0.11, 0.43, 0.047, 0.13, buff)
  }
  // The access landing and door remain inside the solid footprint.
  body.box(f, 0, 2.52, 3.6, 1.64, 2.46, 0.22, bronze)
  body.box(f, 0, 2.5, 3.72, 1.36, 2.4, 0.08, green)
  body.box(f, 0, 3.89, 3.93, 2.03, 0.14, 1.05, fascia)
  for (const s of [-1, 1]) {
    fine.rod(f(s * 0.75, 3.55, 3.69), f(s * 0.75, 3.84, 4.28), 0.034, bronze)
    fine.rod(f(s * 0.08, 2.31, 3.79), f(s * 0.08, 2.69, 3.79), 0.029, buff)
    for (let j = 0; j < 7; j++)
      fine.box(f, s * 0.33, 1.55 + j * 0.086, 3.772, 0.42, 0.047, 0.038, iron)
  }
  fine.box(f, 0, 2.5, 3.77, 0.025, 2.4, 0.018, iron)
  // A small enamel oryx badge identifies the reserve from the steps.
  const sign = bay(1)
  fine.box(sign, 0, 2.49, 3.62, 0.83, 1.05, 0.09, bronze)
  fine.box(sign, 0, 2.49, 3.67, 0.76, 0.98, 0.035, green)
  const mark = (x, y) => sign(x, 2.49 + y, 3.692)
  for (const s of [-1, 1]) {
    fine.face(
      mark(0, -0.32),
      mark(s * 0.06, -0.32),
      mark(s * 0.15, -0.01),
      mark(0, 0.014),
      fascia,
    )
    fine.face(
      mark(0.12 * s, -0.02),
      mark(0.19 * s, -0.03),
      mark(0.29 * s, 0.1),
      mark(0.15 * s, 0.06),
      fascia,
    )
    fine.face(
      mark(s * 0.09, -0.02),
      mark(s * 0.14, -0.02),
      mark(s * 0.18, 0.41),
      mark(s * 0.165, 0.41),
      fascia,
    )
  }
  fine.box(sign, 0, 2.19, 3.696, 0.086, 0.072, 0.012, iron)
  // Opaque, graded sky reflections on the splayed panes. No extra
  // environment map, transparency sorting or second pass for the glass.
  ring(rock, 14.02, 0.99, 3.56, buff, 4.93)
  ring(body, 15.01, 0.24, 5.07, fascia)
  ring(body, 15.25, 0.84, 3.92, green)
  ring(body, 16.09, 0.11, 4, bronze)
  ring(body, 18.42, 0.21, 5.07, bronze)
  ring(body, 18.63, 0.29, 5.18, fascia, 5.25)
  ring(body, 18.92, 0.14, 5.24, green)
  cap(15.01, 5.07, fascia, false)
  cap(15.25, 5.07, buff, true)
  cap(16.09, 4, bronze, false)
  cap(16.2, 4, bronze, true)
  cap(18.42, 5.07, bronze, false)
  cap(18.63, 5.18, fascia, false)
  cap(18.92, 5.25, fascia, true)
  cap(19.06, 5.24, green, true)
  const half = Math.tan(tau / 24)
  for (let i = 0; i < 12; i++) {
    const w = bay(i)
    const lo = 3.8,
      hi = 4.07
    const pane = i % 3 === 1 ? 0x50676d : 0x415964
    body.join(
      body.v(w(-half * lo, 16.2, lo), pane, 0.48),
      body.v(w(half * lo, 16.2, lo), pane, 0.55),
      body.v(w(half * hi, 18.42, hi), pane, 1.1),
      body.v(w(-half * hi, 18.42, hi), pane, 1.06),
    )
    body.rod(w(half * lo, 16.16, lo), w(half * hi, 18.46, hi), 0.094, fascia, 6)
    body.rod(w(0, 16.16, lo), w(0, 18.46, hi), 0.038, bronze, 5)
    body.rod(
      w(half * 4.7, 15.25, 4.7),
      w(half * 4.7, 18.42, 4.7),
      0.07,
      bronze,
      6,
    )
    for (const y of [15.47, 15.84, 16.27])
      body.box(
        w,
        0,
        y,
        4.7,
        2 * half * 4.7,
        0.063,
        0.065,
        y === 16.27 ? fascia : iron,
      )
    for (let j = -2; j <= 2; j++)
      fine.box(w, j * 0.43, 15.76, 4.7, 0.032, 0.97, 0.04, iron)
    for (const y of [18.04, 18.2, 18.36])
      body.box(w, 0, y, 4.49, 2 * half * 4.49, 0.081, 0.32, buff)
  }
  // Braced radio mast with a small obstruction light and two dipoles.
  const mast = bay(2)
  body.rod(mast(0, 19, 1.9), mast(0, 22.49, 1.9), 0.099, iron, 7, 0.044)
  body.rod(
    mast(0, 22.49, 1.9),
    mast(0, 22.66, 1.9),
    0.087,
    0xbc3620,
    7,
    0.074,
    true,
  )
  for (const s of [-1, 1]) {
    body.rod(mast(s * 0.88, 19, 1.9), mast(0, 20.49, 1.9), 0.038, iron)
    const h = 21.28 + 0.45 * s
    body.box(mast, 0.21 * s, h, 1.9, 0.42, 0.055, 0.06, iron)
    body.box(mast, 0.42 * s, h, 1.9, 0.085, 0.78, 0.09, fascia)
  }
  cast(0, 0, 5.36, 1.3)
  cast(0, 0, 3.62, 15, 1.3, 1, 3.5)
  cast(0, 0, 4.93, 19.06, 14.9, 0.95, 5.22)
}
