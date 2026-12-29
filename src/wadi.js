// A continuous loop in polar coordinates. The same profile drives the mesh,
// tyre heightfield, signage, collision corridors and checkpoint logic.
const tau = 2 * Math.PI
export const spacing = 56
const offsets = [
  0, 9, -3, -18, -7, 8, -4, -18, -11, 8, 19, 4, -9, -2, 13, 4, -14, -7, 11, 18,
  3, -14, -9, 0,
]
export const length = spacing * offsets.length
const radius = length / tau
const first = 40
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const smooth = (x) => {
  x = clamp(x, 0, 1)
  return x * x * (3 - 2 * x)
}
const mod = (v, n) => ((v % n) + n) % n
export function centre(s) {
  const n = (s - first) / spacing,
    i = Math.floor(n),
    j = mod(i, offsets.length)
  return (
    radius +
    offsets[j] +
    (offsets[(j + 1) % offsets.length] - offsets[j]) * smooth(n - i)
  )
}
function point(s, d = 0) {
  const a = s / radius,
    r = centre(s) + d
  return { x: Math.cos(a) * r, z: Math.sin(a) * r }
}
function place(s, d = 0) {
  const p = point(s, d),
    a = point(s + 1),
    b = point(s - 1)
  return { ...p, yaw: Math.atan2(a.x - b.x, a.z - b.z) }
}
function along(x, z) {
  return Math.atan2(z, x) * radius
}
function side(x, z) {
  return Math.hypot(x, z) - centre(along(x, z))
}
function hump(v, width) {
  return Math.abs(v) < width ? 0.5 + 0.5 * Math.cos((Math.PI * v) / width) : 0
}
function profile(s, d) {
  // Alternating rocky washes, off-camber shelves, step-ups, and a raised
  // spine. Features are several physics samples wide (2 m grid).
  const a = s / radius
  const u = mod(s, spacing * 6)
  const wash =
    0.63 * hump(u - 15, 5.8) +
    0.86 * hump(u - 26, 6.5) +
    0.52 * hump(u - 36, 5.5)
  const shelf =
    (0.32 * hump(u - 77, 26) - 0.29 * hump(u - 118, 23)) * clamp(d, -8, 8)
  const step = 3.4 * hump(u - 156, 20) + 1.65 * hump(u - 182, 12)
  const spine =
    hump(u - 227, 31) * (3.8 - 3.6 * smooth((Math.abs(d) - 2.6) / 4.7))
  const crosses =
    1.6 * hump(u - 277, 12) * smooth((d + 3) * 0.17) +
    1.7 * hump(u - 299, 13) * smooth((3 - d) * 0.17)
  const ripple = Math.sin(s * 0.65 + d * 0.14) * Math.sin(s * 0.41) * 0.065
  return (
    32 +
    6.7 * Math.sin(a * 4 - 0.81) +
    3.6 * Math.sin(a * 7 + 1.4) +
    1.8 * Math.cos(a * 11) +
    wash +
    shelf +
    step +
    spine +
    crosses +
    ripple
  )
}
function height(x, z, base) {
  const s = along(x, z),
    d = Math.hypot(x, z) - centre(s),
    w = Math.abs(d)
  if (w >= 138) return base(x, z)
  const bank = smooth((w - 7.8) / 10.5) * (4.4 + Math.sin(s * 0.09) * 1.2)
  const ridge =
    smooth((w - 15) / 42) *
    (13 +
      6 * Math.sin(s * 0.057 + w * 0.048) +
      3 * Math.sin(s * 0.16 + w * 0.19))
  const bed = profile(s, d) + bank + ridge
  return w < 32 ? bed : bed + (base(x, z) - bed) * smooth((w - 32) / 106)
}
function surface(x, z) {
  const s = along(x, z),
    d = Math.hypot(x, z) - centre(s),
    w = Math.abs(d)
  const edge = smooth((w - 6.9) / 2.5)
  return {
    softness: 0.22 + 0.045 * Math.sin(0.15 * s) + edge * 0.44,
    iron: 0.39 + edge * 0.48,
    greatDune: 0,
    sabkha: 0.04,
    exposure: 0.62,
    track: w < 12 ? d : undefined,
    arc: s,
  }
}
const gateS = (i) => first + i * spacing
const widths = [5.5, 4.8, 4.55, 4.15, 4, 4.35]
const clearance = (i) => widths[mod(i, widths.length)]
export const gates = offsets.map((_, i) => ({
  s: gateS(i),
  width: clearance(i),
  a: gateS(i) / radius,
}))
// Arc length, rather than radial displacement, gives each metre of the
// winding lane the same value. Never count reverse driving or a reset twice.
const metres = new Float64Array(length + 1)
let previous = point(0)
for (let i = 1; i <= length; i++) {
  const p = point(i)
  metres[i] = metres[i - 1] + Math.hypot(p.x - previous.x, p.z - previous.z)
  previous = p
}
function distance(s) {
  const u = mod(s, length),
    i = Math.floor(u)
  return (
    Math.floor(s / length) * metres[length] +
    metres[i] +
    (u - i) * (metres[i + 1] - metres[i])
  )
}
// A pair of worn lines follows the course. Bake into the existing sand
// vertices to keep the track continuous on slopes on both graphics backends.
function colour(col, d, s) {
  const w = Math.abs(d)
  const a = Math.abs(
    d + 0.32 * Math.sin(s * 0.096) + 0.14 * Math.cos(s * 0.215),
  )
  const edge = smooth((w - 5.6) / 3.2)
  const rut = hump(a - 1.04, 0.64) + 0.62 * hump(a - 2.48, 0.67)
  const line =
    (0.94 - 0.22 * rut + 0.07 * Math.sin(a * 3.7 + s * 0.09)) * (1 - edge) +
    edge
  const gate = Math.abs(mod(s - first + spacing * 0.5, spacing) - spacing * 0.5)
  const contact =
    hump(gate, 1.45) * smooth((w - 3.6) / 1.55) * (1 - smooth((w - 9) / 3))
  col.multiplyScalar(line * (1 - 0.43 * contact))
  col.g *= 1 - 0.065 * (1 - edge)
  col.b *= 1 - 0.16 * (1 - edge)
}
export const wadi = {
  colour,
  point,
  place,
  side,
  height,
  surface,
  start: place(0),
  length,
  gateS,
  clearance,
  distance,
}
const edgeLoss = 0.1
export class WadiProgress {
  constructor() {
    this.next = 0
    this.s = 0
    this.off = 0
    this.high = 0
    this.lateral = 0
  }
  // Sweep the full width of the vehicle through a gate, including frames
  // where the bumper travels farther than the depth of the barrier.
  update(x, z, speed, dt) {
    const s0 = this.s,
      d0 = this.lateral
    const wrapped = along(x, z)
    const s = wrapped + Math.round((s0 - wrapped) / length) * length
    if (Math.abs(s - s0) > Math.max(12, dt * 135 + 2))
      return { loss: edgeLoss, reason: 'edge' }
    const d = Math.hypot(x, z) - centre(s)
    const target = gateS(this.next)
    const gateMargin = clearance(this.next) - 1.02
    const span = Math.max(0.001, s - s0)
    const lateralAt = (station) =>
      d0 + (d - d0) * clamp((station - s0) / span, 0, 1)
    const hit =
      s >= target - 1.95 &&
      Math.max(
        Math.abs(lateralAt(target - 1.95)),
        Math.abs(lateralAt(target + 1.95)),
      ) > gateMargin
    this.off = Math.abs(d) > 9.9 ? this.off + dt : 0
    if (
      hit ||
      this.off > 0.32 ||
      Math.abs(d) > 12.3 ||
      s < Math.max(-5, target - spacing - 4)
    ) {
      const penalty = hit ? clamp(0.08 + speed * 0.008, 0.1, 0.32) : edgeLoss
      return { loss: penalty, reason: hit ? 'barrier' : 'edge' }
    }
    if (s >= target + 1.95) this.next++
    this.s = s
    this.lateral = d
    this.high = Math.max(this.high, distance(s))
    return null
  }
  recovery() {
    const target = gateS(this.next)
    this.s = Math.max(
      0,
      Math.min(
        this.s,
        Math.max(target - spacing + 6, Math.min(target - 16, this.s - 7)),
      ),
    )
    this.off = this.lateral = 0
    return place(this.s)
  }
  get hazard() {
    // Call the next obstacle before reaching the physical ramp.
    const u = mod(this.s + 10, spacing * 6)
    return u < 46
      ? 0
      : u < 129
        ? 1
        : u < 193
          ? 2
          : u < 253
            ? 3
            : u < 310
              ? 4
              : 5
  }
  get remaining() {
    return Math.max(0, Math.ceil(distance(gateS(this.next)) - distance(this.s)))
  }
}
