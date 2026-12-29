// Distances are metres on the world XZ plane. The first point of a route
// is its existing sport spawn. The third coordinate is the *half* gate width.
export const routes = {}
export function route(id, medals, points) {
  const [x, z] = points[0]
  let length = 0
  const gates = points.slice(1).map(([x, z, r], i) => {
    const [px, pz] = points[i]
    const d = Math.hypot(x - px, z - pz)
    const dx = (x - px) / d,
      dz = (z - pz) / d
    length += d
    return { x, z, dx, dz, r, d, length, px, pz }
  })
  for (let i = 0; i < gates.length; i++) {
    const p = gates[i],
      q = gates[i + 1]
    p.turn = q
      ? Math.atan2(p.dz * q.dx - p.dx * q.dz, p.dx * q.dx + p.dz * q.dz)
      : 0
  }
  return (routes[id] = { id, x, z, medals, gates, length })
}

export function timeText(seconds) {
  const cs = Math.round(seconds * 100)
  return (
    Math.floor(cs / 6000) +
    ':' +
    String(Math.floor(cs / 100) % 60).padStart(2, '0') +
    '.' +
    String(cs % 100).padStart(2, '0')
  )
}

export function bestOf(course, storage) {
  try {
    const item = JSON.parse(
      (storage ?? localStorage).getItem('shamal.sprints.v1.' + course.id),
    )
    if (
      item?.splits?.length === course.gates.length &&
      item.splits.every(
        (v, i, a) => Number.isFinite(v) && v > (a[i - 1] || 0) && v < 1e6,
      ) &&
      item.time === item.splits.at(-1)
    )
      return item
  } catch {}
  return null
}

// No score for elapsed time in a menu, tab suspension, time before the
// initial throttle, or photo mode. Called only inside the physics loop.
export class Sprint {
  constructor(course, storage) {
    this.course = course
    this.storage = storage
    this.best = bestOf(course, storage)
    this.reset()
  }
  reset() {
    this.splits = []
    this.index = this.clock = this.recoveries = this.topSpeed = 0
    this.x = this.course.x
    this.z = this.course.z
    this.started = this.done = this.missed = this.record = false
    this.delta = null
    this.flash = 0
    this.lastRecovery = -10
    this.previous = this.best
  }
  get target() {
    return this.course.gates[this.index]
  }
  get medal() {
    return this.done
      ? this.course.medals.filter((t) => this.clock <= t).length
      : 0
  }
  get split() {
    return this.splits.at(-1)
  }
  recover() {
    const q = this.target
    if (!q) return
    if (this.started) {
      this.recoveries++
      this.clock += 2
      this.lastRecovery = this.clock
    }
    this.flash = 0
    this.missed = false
    this.x = q.px
    this.z = q.pz
    return { x: this.x, z: this.z, yaw: Math.atan2(q.dx, q.dz) }
  }
  advance(x, z, dt, throttle, speed) {
    if (this.done || !(dt > 0)) return
    if (!this.started) {
      if (throttle < 0.03) return
      this.started = true
    }
    const q = this.target
    const prevX = this.x,
      prevZ = this.z
    this.x = x
    this.z = z
    this.clock += dt
    this.flash = Math.max(0, this.flash - dt)
    this.topSpeed = Math.max(this.topSpeed, speed)
    const a = x - q.x,
      b = z - q.z
    const u = a * q.dx + b * q.dz
    const v = a * q.dz - b * q.dx
    const prevU = (prevX - q.x) * q.dx + (prevZ - q.z) * q.dz
    const prevV = (prevX - q.x) * q.dz - (prevZ - q.z) * q.dx
    // Swept test for a pass while in the air. A seven-metre deep target
    // lets a driver who missed a flag turn back and collect it from behind.
    const t = prevU !== u ? Math.max(0, Math.min(1, prevU / (prevU - u))) : 1
    const close = Math.abs(prevU + (u - prevU) * t) <= 3.5
    const between = Math.abs(prevV + (v - prevV) * t) <= q.r + 1.55
    const cut = (prevX - x) ** 2 + (prevZ - z) ** 2 > Math.max(8, dt * 105) ** 2
    if (close && between && !cut) {
      this.splits.push(this.clock)
      this.delta = this.previous
        ? this.clock - this.previous.splits[this.index]
        : null
      this.missed = false
      this.index++
      this.flash = 1.66
      if (this.index === this.course.gates.length) {
        this.done = true
        this.record = !this.best || this.clock < this.best.time
        if (this.record) {
          this.best = { time: this.clock, splits: this.splits.slice() }
          try {
            ;(this.storage ?? localStorage).setItem(
              'shamal.sprints.v1.' + this.course.id,
              JSON.stringify(this.best),
            )
          } catch {}
        }
        return 'finish'
      }
      return 'gate'
    }
    if (u > 5) this.missed = true
    if (this.missed && u < -12) this.missed = false
    if (
      Math.hypot(a, b) > Math.max(158, q.d + 66) ||
      (this.missed && Math.hypot(a, b) > 88)
    )
      return 'recover'
  }
}

// Liwa threads the launching ridge before curling around the bowl. The
// remaining routes use natural shoulders and bowls in their own regions.
route(
  'liwa',
  [66, 49, 39],
  [
    [235, -345],
    [235, -272, 20],
    [235, -153, 26],
    [235, -36, 28],
    [217, 76, 31],
    [160, 161, 35],
    [68, 219, 34],
    [-27, 217, 30],
    [-102, 159, 32],
    [-155, 74, 31],
    [-174, -32, 32],
  ],
)
route(
  'badayer',
  [78, 58, 47],
  [
    [-280, -216],
    [-234, -262, 22],
    [-166, -335, 25],
    [-75, -417, 29],
    [5, -484, 32],
    [94, -492, 32],
    [164, -440, 26],
    [195, -350, 28],
    [165, -247, 31],
    [107, -175, 28],
    [9, -152, 33],
  ],
)
route(
  'fossilrock',
  [64, 46, 36],
  [
    [260, 256],
    [224, 319, 19],
    [173, 410, 22],
    [106, 491, 26],
    [11, 542, 30],
    [-84, 534, 24],
    [-130, 464, 25],
    [-138, 378, 23],
    [-89, 297, 25],
    [-5, 246, 27],
    [94, 251, 27],
  ],
)
route(
  'lahbab',
  [68, 48, 38],
  [
    [-44, -424],
    [-98, -455, 18],
    [-184, -505, 22],
    [-284, -544, 26],
    [-389, -537, 29],
    [-454, -465, 26],
    [-476, -375, 28],
    [-426, -298, 26],
    [-335, -249, 26],
    [-214, -238, 26],
    [-121, -294, 28],
  ],
)

// The same landmarks and colliders are present when drivers toggle a
// sprint from free driving. Reserve room for a slide through each gate.
export function inCorridor(id, x, z, radius = 0) {
  const course = routes[id]
  if (!course) return false
  return course.gates.some((q) => {
    const along = clampLength((x - q.px) * q.dx + (z - q.pz) * q.dz, q.d)
    const a = x - q.px - q.dx * along,
      b = z - q.pz - q.dz * along
    return a * a + b * b < (q.r + 7 + radius * 1.28) ** 2
  })
}
function clampLength(v, d) {
  return Math.max(0, Math.min(v, d))
}
