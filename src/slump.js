// Collapse of a freshly cut lip. All volumes here are equivalent heights
// over one 25 cm cell. Only re-route a fraction already lost as the bank
// settles. No input from ambient wind or from the render frame rate.
const clamp = (x) => Math.min(1, Math.max(0, x))
const friction = 0.464 // mobile grains, tan(24.9 degrees)
const repose = 0.635 // static grains, tan(32.4 degrees)
const poolSize = 148
const stamp = (i, j) => (i + 32768) * 65536 + j + 32768

// Sample the two components of downhill grade on the actual patch
// triangle. Unlike a normal interpolated at the contact this preserves
// a break of slope at the toe. A route reset invalidates the whole pool.
export function grade(bed, x, z, v) {
  const h = bed.patchY
  if (!h) return false
  const a = (x - bed.cx) * 0.5 + 12,
    b = (z - bed.cz) * 0.5 + 12
  if (!(a >= 0.68 && b >= 0.68 && a < 23.32 && b < 23.32)) return false
  const i = a | 0,
    j = b | 0,
    k = i * 25 + j
  if (a - i > b - j) {
    v.gx = (h[k] - h[k + 25]) * 0.5
    v.gz = (h[k + 25] - h[k + 26]) * 0.5
  } else {
    v.gx = (h[k + 1] - h[k + 26]) * 0.5
    v.gz = (h[k] - h[k + 1]) * 0.5
  }
  return true
}

export function slumps(bed) {
  const pool = Array.from({ length: poolSize }, () => ({})),
    slope = {}
  let size = 0,
    last = 0
  let launched = 0,
    moving = 0,
    released = 0,
    dropped = 0,
    retired = 0
  function start(m) {
    const x = m.i * 0.25,
      z = m.j * 0.25
    if (size === poolSize || !grade(bed, x, z, slope)) return false
    const { gx, gz } = slope
    const g2 = gx * gx + gz * gz
    if (g2 < 0.0676) return false
    const g = Math.sqrt(g2)
    // Look down the exposed side of this specific ridge. Do not initiate
    // a slide into another ridge or a cut protected by a compacted tread.
    const dx = Math.round(gx / g),
      dz = Math.round(gz / g)
    const root = bed.marks.get(stamp(m.i + dx, m.j + dz))
    if (root && (root.depth < -0.004 || root.packed > 0.16)) return false
    const rise = m.peak - Math.max(0, root?.depth || 0)
    const local = g + rise * (dx && dz ? 2.828 : 4)
    if (local <= repose) return false
    const f = clamp((local - repose) * 3.8)
    const amount = (m.peak - m.target) * (0.26 + 0.58 * f)
    if (amount < 0.0032) return false
    // Merge adjacent releases in the same surge; preserve its volume
    // and centroid. Uphill and downhill lobes remain independent.
    for (let k = size - 1; k >= Math.max(0, size - 14); k--) {
      const a = pool[k]
      if (a.age > 0.08 || a.mass + amount > 0.041 || a.vx * gx + a.vz * gz <= 0)
        continue
      if ((a.x - x) ** 2 + (a.z - z) ** 2 > 0.191) continue
      a.mass += amount
      a.x += ((x - a.x) * amount) / a.mass
      a.z += ((z - a.z) * amount) / a.mass
      moving += amount
      released += amount
      return true
    }
    const a = pool[size++]
    const launch = Math.sqrt(9.81 * Math.max(0.004, rise)) * (0.53 + 0.61 * f)
    a.x = x
    a.z = z
    a.vx = (gx * launch) / g
    a.vz = (gz * launch) / g
    a.age = 0
    a.mass = amount
    // Steeper, convex breaks can sustain a longer runout. Require
    // a real downhill continuation so a flat landing stops the fan.
    const behind = grade(bed, x - (2 * gx) / g, z - (2 * gz) / g, slope)
    const back = behind ? (slope.gx * gx + slope.gz * gz) / g : g
    a.cascade = clamp((g - 0.525) * 6) * clamp((g - back - 0.074) * 5)
    a.length = 0.13
    a.distance = 0
    a.seed = (m.i * 79 + m.j * 61) & 15
    moving += amount
    released += amount
    launched++
    return true
  }
  function step(dt) {
    if (!size) return
    for (let i = size - 1; i >= 0; i--) {
      const a = pool[i]
      const visible = grade(bed, a.x, a.z, a)
      a.age += dt
      if (visible) {
        const g2 = a.gx * a.gx + a.gz * a.gz
        const downhill = (9.81 * dt) / (1 + g2)
        // Resolve gravity parallel to the surface. Coulomb friction
        // opposes travel, with modest drag as the tongue spreads.
        const vx = a.vx + a.gx * downhill,
          vz = a.vz + a.gz * downhill
        const s = Math.sqrt(vx * vx + vz * vz)
        const speed =
          Math.max(0, s - friction * downhill * (1 - 0.18 * a.cascade)) /
          (1 + dt * (0.53 + 0.18 * s))
        const u = speed / Math.max(s, 0.0001)
        a.vx = vx * u
        a.vz = vz * u
        a.x += a.vx * dt
        a.z += a.vz * dt
        a.distance += speed * dt
        a.length = Math.min(a.distance + 0.16, 0.24 + 0.35 * speed)
        // Accumulate a small fan at the foot. Each deposit is deducted
        // exactly once. Suppress deposits when the moving patch expires.
        if (
          a.age < 1.54 + 0.84 * a.cascade &&
          speed > 0.061 &&
          a.distance < 3.22 + 2.1 * a.cascade
        )
          continue
        const deliver = Math.min(0.025, a.mass)
        const norm = 1 / Math.max(0.032, Math.sqrt(g2))
        if (a.distance > 0.13 && bed.deposit) {
          if (bed.deposit(a.x, a.z, a.gx * norm, a.gz * norm, deliver, true))
            dropped += deliver
          else retired += deliver
        } else retired += deliver
        retired += a.mass - deliver
      } else retired += a.mass
      moving -= a.mass
      size--
      pool[i] = pool[size]
      pool[size] = a
    }
  }
  return {
    start,
    tick() {
      const dt = bed.time - last
      last = bed.time
      if (dt > 0) step(Math.min(dt, 1 / 24))
    },
    clear() {
      size = 0
      last = bed.time
      launched = moving = released = dropped = retired = 0
    },
    get count() {
      return size
    },
    get totals() {
      return { launched, moving, released, dropped, retired }
    },
    pool,
  }
}
