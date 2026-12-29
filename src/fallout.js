// One representative parcel of the heavy grains shed by each contact
// sweep. Dust and high-frequency spray can vary with render quality. The
// mass delivered back to a rut and its arrival time must not.
import { undisturbed } from './spindrift.js'
const sat = (x) => Math.min(1, Math.max(0, x))
const carry = Float32Array.from(
  { length: 25 },
  (_, i) => (1 - Math.exp((-1.41 * i) / 30)) / 1.41,
)

export function fallout(bed) {
  // At most four parcels per 30 Hz tick, retired within 24 ticks.
  const pool = Array.from({ length: 100 }, () => ({}))
  let size = 0
  function cast(p, w, tyre, axle) {
    if (!tyre || !bed.deposit || !Number.isFinite(w.contactY)) return
    const soft = sat((p.soft - 0.16) / 0.86)
    // The spray budget comes from the volume cut by the tyre. Reserve
    // the remainder for compaction and the two lips beside the rut.
    const throwFraction = sat(0.69 * tyre.flow + 0.37 * p.bank + 0.3 * p.spin)
    const volume =
      p.depth * p.half * 1.72 * Math.min(1.38, p.travel + p.spin * 0.32)
    const amount = Math.min(
      0.024,
      (volume *
        (0.036 + 0.089 * throwFraction) *
        soft *
        throwFraction *
        (p.front ? 0.63 : 1)) /
        (0.25 * 0.25),
    )
    if (amount < 0.003 || size >= pool.length) return
    const a = pool[size++]
    a.t = 0
    const shoulder = axle % 2 ? 1 : -1
    // Most of the flow goes to the leading edge in a slide. A rolling
    // tyre sheds material behind and just outside the footprint.
    const side = p.bike ? Math.sign(p.slide) || 1 : shoulder
    const fling =
      (0.9 + throwFraction * 2.45) *
      (side * (1 - 0.79 * p.bank) + p.slide * (0.46 + 0.71 * p.bank))
    const spin = tyre.spinSlip || 0,
      locked = tyre.brakeSlip || 0
    const rear =
      (1.48 + throwFraction * 3.7) * (1 + 0.49 * spin - 0.89 * locked)
    a.dx = fling * (1 + 0.21 * locked - 0.16 * spin) * p.uz - rear * p.ux
    a.dz = -fling * (1 + 0.21 * locked - 0.16 * spin) * p.ux - rear * p.uz
    const scale = 1 / Math.max(0.5, Math.hypot(a.dx, a.dz))
    a.nx = a.dx * scale
    a.nz = a.dz * scale
    a.h = amount
    a.x = p.x
    a.z = p.z
    a.y = w.contactY
    a.slope = -(a.dx * w.normalX + a.dz * w.normalZ) / Math.max(0.32, w.normalY)
    a.up = (0.71 + 1.62 * throwFraction) * (p.front ? 0.85 : 1)
    a.up *= 1 + 0.18 * spin - 0.21 * locked
    a.last = 0
    a.clearance = 0.018
  }
  function advance() {
    let j = 0
    for (let i = 0; i < size; i++) {
      const a = pool[i]
      const tick = ++a.t,
        t = tick / 30,
        s = carry[tick]
      const x = a.x + a.dx * s,
        z = a.z + a.dz * s
      const y = a.y + a.slope * s
      const h = bed.patchY ? undisturbed(bed, x, z) : y
      if (h < -900) continue
      const gap = y + 0.018 + a.up * s - 4.905 * t * t - h
      if (gap <= 0) {
        // Interpolate the crossing to avoid dropping an entire row into
        // the wrong cell on an upslope. Never overwrite a compressed rut.
        const r = a.clearance / Math.max(0.0001, a.clearance - gap)
        const hit = a.last + (s - a.last) * r
        bed.deposit(a.x + a.dx * hit, a.z + a.dz * hit, a.nx, a.nz, a.h)
      } else if (tick < 24) {
        a.last = s
        a.clearance = gap
        pool[i] = pool[j]
        pool[j++] = a
      }
    }
    size = j
  }
  return {
    cast,
    advance,
    clear() {
      size = 0
    },
    get size() {
      return size
    },
  }
}
