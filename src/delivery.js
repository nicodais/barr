// Karak Rush uses the Fossil Rock height field. A service circle is
// always on the open side of the landmark, never inside a building.
const cafe = (x, z, dx, dz) => ({ x, z, dx, dz, id: 'teastand', cafe: true })
export const cafes = [
  cafe(0, 0, 11, 16),
  cafe(-138, 144, 0, 20),
  cafe(212, -30, 19, -7),
  cafe(-128, -110, 11, -16),
]
export const customers = [
  ['coffeehearth', 'Dune camp', 'مخيم الكثبان', 0, 190, 16, 3, 75],
  ['falconry', 'Falconers', 'الصقّارون', 262, 92, 16, 0, 125],
  ['majlis', 'VIP majlis', 'مجلس الضيوف', -267, 174, -21, 0, 175],
  ['cameltrack', 'Camel trainers', 'مضمّرو الهجن', -277, -99, -31, -12, 155],
  ['fossilbed', 'Ridge crew', 'فريق الجبل', 110, -154, 18, -7, 135],
  // Allow for Mleiha's square corner tower behind the guards. Only the
  // building moves. The delivery circle and fare stay at the same point.
  ['watchtower', 'Fort guards', 'حرّاس الحصن', -147, -268, -31, -3, 180],
].map(([id, en, ar, x, z, dx, dz, base], index) => ({
  id,
  en,
  ar,
  x,
  z,
  dx,
  dz,
  base,
  index,
}))
export const distance = (p, q) => Math.hypot(p.x - q.x, p.z - q.z)
export const radius = 15
// The counter and the people face the approach. Offset toward one side
// so that the ring stays open, and keep the queue clear of the landmark.
function service(s) {
  const contacts = []
  if (s.cafe) {
    contacts.push({ kind: 'cyl', x: 1.8, y: 2.35, z: 0.15, r: 0.07, hy: 2.35 })
    // The stall is built with its counter facing local +Z. Rotate the
    // complete footprint toward the refill circle, including soft contacts.
    return { cafe: true, yaw: Math.atan2(-s.dx, -s.dz), contacts }
  }
  const d = Math.hypot(s.dx, s.dz)
  const sin = -s.dx / d,
    cos = -s.dz / d
  const side = s.id === 'cameltrack' ? -7.1 : 7.1
  const x = side * cos + (d - 16.8) * sin,
    z = -side * sin + (d - 16.8) * cos
  const count = 2 + (s.index % 3)
  const half = Math.max(1.25, count * 0.437 + 0.3)
  contacts.push({
    kind: 'box',
    x: x + 0.3 * sin,
    z: z + 0.3 * cos,
    rotY: Math.atan2(sin, cos),
    hx: half,
    hy: 0.52,
    hz: 0.94,
    y: 0.45,
  })
  if (s.id === 'coffeehearth') {
    for (const i of [-1, 1])
      for (const j of [-1, 1])
        contacts.push({
          kind: 'cyl',
          x: i * 3.5,
          z: j * 2.8,
          r: 0.11,
          y: 1.4,
          hy: 1.4,
        })
  }
  return { count, half, seed: 167 + 1747 * s.index, x, z, sin, cos, contacts }
}
export function deliveryDistrict(region) {
  const padFootprints = {}
  const pois = [...cafes, ...customers].map((s) => {
    const r = s.cafe
      ? 8
      : s.id === 'cameltrack'
        ? 19
        : s.id === 'watchtower'
          ? 17
          : s.id === 'majlis'
            ? 14
            : 10
    padFootprints[s.id] = { lengthR: r, widthR: r, angle: 0 }
    return {
      x: s.x + s.dx,
      z: s.z + s.dz,
      id: s.id,
      name: s.en || 'Karak',
      radius: 40,
      model: s.id === 'watchtower' ? 'mleiha' : undefined,
      service: service(s),
      lines: [],
    }
  })
  // Move the western crest away from the starting hollow. The old ridge
  // compounded the climb out of the bowl to 46°, which made the wagon
  // roll back on the normal tea pedal. Keep Fossil Rock itself untouched.
  const sculpted = region.sculpted?.map((hill) =>
    hill.x === -120 && hill.z === -40
      ? { ...hill, x: -165, height: 20, widthR: 91 }
      : hill,
  )
  return { ...region, sculpted, pois, padFootprints }
}
export function opening(index) {
  const target = customers[index]
  return { x: 0, z: 0, yaw: Math.atan2(target.x, target.z) }
}
const clamp = (x, l = 0, h = 1) => Math.max(l, Math.min(h, x))
export function ticket(c, place) {
  const metres = Math.round(distance(c, place))
  return {
    place,
    metres,
    fee: place.base + 5 * Math.round((metres - 190) / 20),
    due: Math.ceil(7 + metres / 16),
  }
}
function nearest(p) {
  return cafes.reduce((a, b) => (distance(p, a) < distance(p, b) ? a : b))
}
// A damped wave along each axis and a shorter rebound at the rim.
// The glass and the spillage calculation use the same liquid state.
export class Carry {
  constructor() {
    this.fill()
  }
  fill() {
    this.tea = 1
    this.tilt =
      this.rate =
      this.surge =
      this.surgeRate =
      this.wave =
      this.crest =
      this.risk =
      this.grace =
      this.splash =
        0
    this.splashSide = 1
    this.cause = ''
  }
  get percent() {
    return Math.max(0, Math.ceil(this.tea * 100 - 1e-7))
  }
  motion(dt, s) {
    this.splash *= Math.exp(-dt * 4)
    if (!this.tea) return 0
    this.grace = Math.max(0, this.grace - dt)
    const side = s.airborne
      ? 0
      : clamp(Math.sin(s.roll) + s.across * 0.68, -1.7, 1.7)
    const fore = s.airborne
      ? 0
      : clamp(Math.sin(s.pitch) + s.along * 0.63, -1.6, 1.6)
    this.rate += ((side - this.tilt) * 81 - this.rate * 6.6) * dt
    this.tilt += this.rate * dt
    this.surgeRate += ((fore - this.surge) * 86 - this.surgeRate * 7) * dt
    this.surge += this.surgeRate * dt
    this.wave = Math.min(1.5, this.wave * Math.exp(-4.5 * dt) + s.hit)
    this.crest = clamp(
      (Math.abs(this.rate) + Math.abs(this.surgeRate)) * 0.027 +
        this.wave * 0.49,
    )
    const level =
      Math.hypot(this.tilt, this.surge) + this.crest + 0.42 * this.wave
    // More headroom in a half-empty glass. Steady pace alone adds no risk.
    const high = 0.52 + 0.48 * (1 - this.tea)
    const load = level - high
    const force = s.rollover ? 1 : s.hit > 0.32 ? 0.085 + 0.32 * s.hit : 0
    this.risk = clamp(
      this.risk + dt * (load > 0 ? load * 2.55 : -0.58) + s.hit * 0.46,
    )
    if (s.rollover) this.cause = 'roll'
    else if (s.hit > 0.28) this.cause = s.crash ? 'barrier' : 'landing'
    else if (this.wave < 0.18)
      this.cause =
        Math.abs(s.along) > 0.77 && s.along < 0
          ? 'brake'
          : Math.abs(s.across) > 0.44
            ? 'turn'
            : Math.abs(s.roll) > 0.38 || Math.abs(s.pitch) > 0.38
              ? 'slope'
              : 'bumps'
    if (!s.rollover && (this.grace > 0 || (!force && this.risk < 1))) return 0
    const before = this.percent
    this.tea = Math.max(
      0,
      this.tea - (force || clamp(0.09 + 0.12 * load, 0.09, 0.23)),
    )
    this.risk = 0.14
    this.splash = 1
    this.splashSide = this.tilt < 0 ? 1 : -1
    this.grace = 0.85
    return before - this.percent
  }
}

export class DeliveryRun extends Carry {
  delivery = true
  rules = { medals: [160, 460, 900] }
  time = 0
  left = 60
  score = 0
  distance = 0
  streak = 0
  bestStreak = 0
  delivered = 0
  lost = 0
  totalTea = 0
  spills = 0
  status = 'ready'
  repairTime = 0
  event = null
  scale = 1
  constructor(index = 0) {
    super()
    this.collect(cafes[0], customers[index])
  }
  get metres() {
    return Math.floor(this.distance)
  }
  get average() {
    return this.delivered ? Math.round(this.totalTea / this.delivered) : 0
  }
  get medal() {
    return this.rules.medals.filter((m) => this.score >= m).length
  }
  get multiplier() {
    return this.streak >= 4 ? 2 : this.streak >= 2 ? 1.5 : 1
  }
  get target() {
    return this.order?.place || this.pickup
  }
  get remaining() {
    return this.order ? this.deadline - this.time : 0
  }
  get hot() {
    return this.remaining > 0
  }
  get tip() {
    return Math.max(0, Math.ceil(this.remaining)) * 2
  }
  get value() {
    return this.order
      ? Math.round(
          (this.order.fee *
            (this.hot ? 1 : 0.65) *
            (this.tea === 1 ? 1.5 : this.tea >= 0.95 ? 1.25 : 1) *
            this.tea +
            this.tip * this.tea +
            this.tricks) *
            this.multiplier,
        )
      : 0
  }
  get next() {
    return this.options[this.choice]
  }
  get progress() {
    return this.order ? clamp(this.remaining / this.order.due) : 0
  }
  notify(type, details = {}) {
    this.event = { type, at: this.time, ...details }
  }
  start() {
    if (this.status === 'ready') this.status = 'running'
  }
  collect(from, customer) {
    this.order = ticket(from, customer)
    this.deadline = this.time + this.order.due
    this.fill()
    this.tricks = 0
    this.pickup = null
    this.repaired = false
    this.notify('pickup')
  }
  choose() {
    if (this.status === 'running' && !this.order)
      this.choice = (this.choice + 1) % this.options.length
  }
  returnToCafe(p) {
    const previous = this.order.place
    this.order = null
    this.pickup = nearest(p)
    this.tea = this.risk = this.wave = this.crest = this.tilt = this.surge = 0
    const options = customers
      .filter((c) => c !== previous)
      .map((c) => ticket(this.pickup, c))
      .sort((a, b) => a.metres - b.metres)
    this.options = [options[0], options[2], options[4]]
    this.choice = 0
    this.repaired = false
    this.refillAfter =
      this.time + (distance(p, this.pickup) <= radius ? 0.85 : 0)
  }
  clock(dt) {
    if (this.status !== 'running') return
    const t = Math.min(this.left, dt)
    this.time += t
    this.left -= t
    if (this.left <= 1e-7) {
      this.status = 'timeout'
      this.left = 0
    }
  }
  step(dt, s, p, wear = s) {
    if (this.status !== 'running') return
    if (wear.health <= 0) {
      this.status = 'wrecked'
      return
    }
    this.distance += s.speed * dt
    const shop = nearest(p)
    const upright = !s.rolled && !s.rollover && !s.airborne
    const onPad = upright && distance(shop, p) <= radius
    if (
      onPad &&
      wear.health <= 85 &&
      !this.repaired &&
      s.speed < 1.8 &&
      this.left > 4
    ) {
      this.repairTime += dt
      if (this.repairTime >= 0.65) {
        this.left -= 4
        this.repaired = true
        wear.repair()
        this.notify('repair')
      }
    } else this.repairTime = 0
    if (!this.order) {
      if (onPad && this.time >= this.refillAfter)
        this.collect(shop, this.next.place)
      return
    }
    const lost = this.motion(dt, s)
    if (lost) {
      this.spills++
      this.notify('spill', { loss: lost, reason: this.cause })
      if (!this.tea) {
        this.streak = 0
        this.lost++
        this.returnToCafe(p)
        this.notify('empty', { reason: this.cause })
        return
      }
    } else if (s.clean && !this.tricks) {
      this.tricks = 30
      this.notify('jump')
    }
    if (upright && distance(this.target, p) <= radius) {
      const cash = this.value
      const extra = Math.round(
        (this.hot ? 1 : 0.52) *
          (0.45 + 0.55 * this.tea) *
          (11 + this.order.metres / 28),
      )
      const gain = Math.min(extra, Math.floor(90 - this.left))
      const full = this.tea === 1
      this.score += cash
      this.left += gain
      this.totalTea += this.percent
      this.delivered++
      this.streak = this.hot && this.tea >= 0.75 ? this.streak + 1 : 0
      this.bestStreak = Math.max(this.bestStreak, this.streak)
      this.returnToCafe(p)
      this.notify('paid', { cash, gain, full })
    }
  }
}
