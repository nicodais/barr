// Both challenges consume the same simulated seconds as Gate Sprint.
// Menus, tab suspension, camera mode and a parked starting grid cost nothing.
export const rushLimits = {
  liwa: [1800, 6200, 15000],
  badayer: [1700, 6000, 14800],
  fossilrock: [950, 3500, 8000],
  lahbab: [1450, 5000, 12000],
}
export const huntLimits = {
  liwa: [Infinity, 84, 56],
  badayer: [Infinity, 80, 52],
  fossilrock: [Infinity, 92, 62],
  lahbab: [Infinity, 82, 54],
}
const patterns = {
  liwa: [
    [-88, 116],
    [-268, 188],
    [-428, 92],
    [-384, -76],
    [-180, -140],
    [-112, -300],
  ],
  badayer: [
    [60, 80],
    [0, 252],
    [-56, 396],
    [12, 524],
    [204, 472],
    [200, 308],
  ],
  fossilrock: [
    [92, 124],
    [176, 292],
    [132, 468],
    [-56, 524],
    [-224, 520],
    [-376, 424],
  ],
  lahbab: [
    [-80, 112],
    [-248, 92],
    [-304, -68],
    [-196, -236],
    [-288, -424],
    [-460, -440],
  ],
}
const angle = (x, z) => Math.atan2(x, z)
const dist = (a, b) => Math.hypot(b.x - a.x, b.z - a.z)
const controls = (input) => input.throttle > 0.04 || input.brake > 0.04
export function bestKey(kind, region) {
  return 'shamal.challenges.1.' + kind + '.' + region
}
export function bestResult(kind, region, storage) {
  try {
    const n = Number((storage ?? localStorage).getItem(bestKey(kind, region)))
    if (Number.isFinite(n) && n > 0 && n < 1e8) return n
  } catch {}
  return null
}
class Challenge {
  constructor(kind, region, storage) {
    this.kind = kind
    this.region = region
    this.limits = (kind === 'roam' ? huntLimits : rushLimits)[region]
    this.previous = bestResult(kind, region, storage)
    this.storage = storage
    this.started = this.done = this.record = false
    this.saved = true
    this.elapsed = this.result = this.flash = this.peak = 0
    this.message = ''
  }
  tick(dt, input, t) {
    if (this.done || dt <= 0 || !Number.isFinite(dt)) return false
    if (!this.started) {
      if (!controls(input)) return false
      this.started = true
    }
    this.elapsed += dt
    this.flash = Math.max(0, this.flash - dt)
    if (t.wheelsOnGround >= 2 && !t.rolledOver)
      this.peak = Math.max(this.peak, Math.round(t.speedKph))
    return true
  }
  complete() {
    if (this.done) return
    this.done = true
    const v = this.result
    const lower = this.kind === 'roam'
    this.medal = this.limits.filter((n) => (lower ? v <= n : v >= n)).length
    this.record =
      v > 0 &&
      (!this.previous || (lower ? v < this.previous : v > this.previous))
    if (this.record) {
      try {
        ;(this.storage ?? localStorage).setItem(
          bestKey(this.kind, this.region),
          String(v),
        )
      } catch {
        this.saved = false
      }
    }
  }
}
export class StyleRush extends Challenge {
  constructor(region, storage) {
    super('bash', region, storage)
    this.deadline = 60
    this.banked = this.lost = this.longest = this.bonus = 0
    this.extra = false
    this.brakeHold = 0
    this.cashouts = 0
    this.chains = []
    this.highs = { air: 0, drift: 0, carve: 0 }
    this.holdingBrake = false
    this.feats = new Set()
  }
  get left() {
    return Math.max(0, this.deadline - this.elapsed)
  }
  event(e) {
    if (!this.started || this.done) return
    if (e.type === 'lost') {
      this.lost += e.points
      this.flash = 1.2
      this.message = 'lost'
      this.amount = e.points
      return
    }
    if (e.type !== 'bank' || e.points <= 0) return
    this.result += e.points
    this.banked++
    this.longest = Math.max(this.longest, e.points)
    // Only settled moves belong in the report. Keep a short leaderboard
    // of chains, including the multiplier the player actually cashed in.
    const moves = Object.keys(this.highs).filter((key) => e.result[key] > 0)
    for (const key of moves)
      this.highs[key] = Math.max(this.highs[key], e.result[key])
    this.chains.push({
      points: e.points,
      at: this.elapsed,
      links: e.links || 1,
      multiplier: e.multiplier || 1,
    })
    this.chains.sort((a, b) => b.points - a.points)
    if (this.chains.length > 5) this.chains.length = 5
    this.flash = 1.65
    this.message = 'bank'
    this.amount = e.points
    this.gained = 0
    // First successful jump, slide and sidehill each buy three seconds.
    // A risky stunt that never banks cannot extend the timer.
    if (this.extra) return
    for (const key of moves) {
      if (!this.feats.has(key)) {
        this.feats.add(key)
        this.deadline += 3
        this.message = 'bonus'
        this.bonus += 3
        this.gained += 3
      }
    }
  }
  update(dt, input, t, line) {
    if (!this.tick(dt, input, t)) return
    // Foot brake can secure a live chain early. Handbrake stays a drift
    // input and never cashes a chain while the car is still sideways.
    this.holdingBrake =
      line.points > 0 && input.brake > 0.24 && !(input.handbrake > 0.05)
    const safe =
      this.holdingBrake &&
      !t.airborne &&
      !t.rolledOver &&
      t.wheelsOnGround >= 3 &&
      Math.abs(t.slipAngle) < 0.22 &&
      Math.abs(t.rollAngle) < 0.76
    this.brakeHold = safe ? this.brakeHold + dt : 0
    if (this.brakeHold >= 0.38 - 1e-7) {
      this.brakeHold = 0
      this.cashouts++
      line.bank()
    }
    if (this.left > 1e-7) return
    // One last chance to save a live line. No endless chaining past zero.
    if (line.points > 0 && this.elapsed < this.deadline + 5 - 1e-7) {
      this.extra = true
      return
    }
    if (line.points > 0) line.reset('timeout')
    this.complete()
  }
}
// Surveyed on the driving heightfield, including the approach and exit
// slopes. Keep the same centre lines on phones, desktop and replays.
export function survey(region, h, variant = 0) {
  // Eight reproducible layouts inside the protected rock corridor.
  // Keep total suggested distance within five percent of the base tour.
  const points = patterns[region]
  const length = (arr) =>
    arr.reduce((n, p, i) => n + dist(p, arr[i - 1] || { x: 0, z: 0 }), 0)
  const base = points.map(([x, z]) => ({ x, z, y: h(x, z) }))
  if (!variant) return base
  const spots = base.map(({ x, z, y }, i) => {
    const a = (variant * Math.PI) / 4 + i * 2.4
    for (const r of [12, 8, 4]) {
      const u = x + Math.cos(a) * r,
        v = z + Math.sin(a) * r
      const height = h(u, v)
      if (Math.abs(y - height) < 0.58 * r) return { x: u, z: v, y: height }
    }
    return { x, z, y }
  })
  if (Math.abs(length(spots) / length(base) - 1) > 0.05)
    spots.forEach((p, i) => {
      p.x = (p.x + base[i].x) / 2
      p.z = (p.z + base[i].z) / 2
      p.y = h(p.x, p.z)
    })
  // Pick an off-centre rise along a surveyed leg. Players can skip it.
  let best = -Infinity
  for (let i = 1; i < spots.length; i++) {
    const a = base[i - 1],
      b = base[i],
      d = dist(a, b)
    for (const side of [-15, 15]) {
      const x = (a.x + b.x) / 2 + (side * (b.z - a.z)) / d
      const z = (a.z + b.z) / 2 - (side * (b.x - a.x)) / d
      const y = h(x, z),
        rise = y - (a.y + b.y) / 2
      if (rise > best) {
        best = rise
        spots.gold = { x, y, z, gold: true }
      }
    }
  }
  spots.variant = variant
  return spots
}
// Keep the suggested route clear of large rocks. Shortcuts away from it
// are genuine cross-country choices, with the normal scenery contacts.
export function onTrail(region, x, z, radius = 0) {
  let ax = 0,
    az = 0
  const route = patterns[region]
  if (!route) return false
  for (const [bx, bz] of route) {
    const dx = bx - ax,
      dz = bz - az
    const t = Math.max(
      0,
      Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)),
    )
    const u = x - ax - dx * t,
      v = z - az - dz * t
    if (u * u + v * v < (18 + radius * 1.3) ** 2) return true
    ax = bx
    az = bz
  }
  return false
}
export class TrailHunt extends Challenge {
  constructor(region, spots, storage) {
    super('roam', region, storage)
    this.spots = spots
    this.gold = spots.gold
    this.gotGold = false
    this.goldMask = 1 << spots.length
    if (spots.variant) {
      this.region = region + '.wild' + spots.variant
      this.previous = bestResult('roam', this.region, storage)
    }
    this.found = 0
    this.index = 0
    this.target = 0
    this.bonus = this.resets = this.precise = 0
    this.last = null
    this.bearing = this.distance = 0
    this.order = []
    this.checkpoint = -1
    this.struggling = 0
    this.splits = []
    this.reference = []
    try {
      const r = JSON.parse(
        (storage ?? localStorage).getItem(
          bestKey(this.kind, this.region) + '.splits',
        ),
      )
      if (
        Array.isArray(r) &&
        r.length === spots.length &&
        r.at(-1) === this.previous &&
        r.every(
          (v, i) =>
            Number.isFinite(v) &&
            v > 0 &&
            (!i || v >= r[i - 1] - (spots.gold ? 7 : 0)),
        )
      )
        this.reference = r
    } catch {}
  }
  has(i) {
    return (this.found & (1 << i)) !== 0
  }
  resetCar() {
    if (this.done || !this.started) return
    this.last = null
    this.pending = null
    this.resets++
    this.struggling = 0
    this.message = 'reset'
    this.flash = 1.4
  }
  restartPoint() {
    const start = this.spots[this.checkpoint] || { x: 0, z: 0 }
    const dest = this.spots[this.target]
    return {
      x: start.x,
      z: start.z,
      yaw: angle(dest.x - start.x, dest.z - start.z),
    }
  }
  aim(p, yaw) {
    let best = Infinity
    const current = this.target
    for (let i = 0; i < this.spots.length; i++) {
      if (this.has(i)) continue
      const spot = this.spots[i]
      const dx = spot.x - p.x,
        dz = spot.z - p.z
      const bearing = angle(dx, dz) - yaw
      const d = Math.hypot(dx, dz)
      // Let the driver choose another line by turning toward it. Switching
      // has hysteresis, so adjacent flags cannot flicker back and forth.
      const cost =
        d +
        Math.min(d * 0.72, 110) * (1 - Math.cos(bearing)) -
        (i === current ? 24 : 0)
      if (cost < best) {
        this.bearing = bearing
        this.distance = d
        best = cost
        this.target = i
      }
    }
  }
  updateTime() {
    this.result = Math.max(0, this.elapsed + this.resets * 2 - this.bonus)
  }
  // Keep the displayed race time moving during a tow. There is no
  // driving position to score and no manual reset penalty.
  tow(dt, input, t) {
    if (this.tick(dt, input, t)) this.updateTime()
  }
  update(dt, input, t, p, yaw) {
    const driving = this.tick(dt, input, t)
    if (this.done) return
    if (driving)
      this.struggling =
        input.throttle > 0.5 && t.speedKph < 6 && !t.airborne
          ? this.struggling + dt
          : 0
    const old = this.last
    const safe = old && dist(p, old) <= Math.max(6, dt * 90)
    this.last ??= { x: p.x, z: p.z }
    this.last.x = p.x
    this.last.z = p.z
    if (
      driving &&
      safe &&
      !t.rolledOver &&
      !t.airborne &&
      t.wheelsOnGround >= 2
    ) {
      if (this.gold && !this.gotGold && dist(this.gold, p) <= 7) {
        this.gotGold = true
        this.bonus += 5
        this.found |= this.goldMask
        this.message = 'gold'
        this.flash = 1.7
      }
      for (let i = 0; i < this.spots.length; i++) {
        const d = dist(this.spots[i], p)
        if (this.has(i) || d > 16) continue
        // Keep the marker lit through the approach. Award the cut at
        // seven metres, or a standard tag on the way out (also at rest).
        if (!this.pending) this.pending = { i, closest: d, first: this.elapsed }
        this.pending.closest = Math.min(this.pending.closest, d)
        break
      }
      if (this.pending != null) {
        const { i, closest, first } = this.pending
        const d = dist(this.spots[i], p)
        if (d <= 7 || d > closest + 0.35 || this.elapsed - first > 1.25) {
          this.found |= 1 << i
          this.checkpoint = i
          this.order.push(i)
          this.index++
          this.message = 'found'
          this.flash = 1.2
          if (d <= 7) {
            this.bonus += 2
            this.precise++
            this.message = 'precision'
            this.flash = 1.55
          }
          this.pending = null
        }
      }
    }
    if (!safe || t.rolledOver || t.airborne) this.pending = null
    this.updateTime()
    if (this.index > this.splits.length) this.splits.push(this.result)
    if (this.index === this.spots.length) {
      this.complete()
      if (this.saved && this.record)
        try {
          ;(this.storage ?? localStorage).setItem(
            bestKey(this.kind, this.region) + '.splits',
            JSON.stringify(this.splits),
          )
        } catch {}
      return
    }
    this.aim(p, yaw)
  }
}
