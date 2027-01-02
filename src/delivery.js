// Karak Rush uses the Fossil Rock height field. A service circle is
// always on the open side of the landmark, never inside a building.
const cafe = (x, z, dx, dz) => ({ x, z, dx, dz, id: 'teastand', cafe: true })
export const cafes = [
  cafe(-500, -155, -20, -3),
  cafe(-440, 365, -7, 19),
  cafe(105, 598, -3, 20),
  cafe(425, 170, 19, -7),
]
export const customers = [
  ['coffeehearth', 'Dune camp', 'مخيم الكثبان', -230, 165, 3, -17, 75],
  ['falconry', 'Falconers', 'الصقّارون', 140, 236, 3, -17, 125],
  ['majlis', 'VIP majlis', 'مجلس الضيوف', -590, 70, -21, 4, 175],
  ['cameltrack', 'Camel trainers', 'مضمّرو الهجن', -135, 505, -16, 29, 155],
  ['fossilbed', 'Ridge crew', 'فريق الجبل', 375, 610, 19, 3, 135],
  // Allow for Mleiha's square corner tower behind the guards. Only the
  // building moves. The delivery circle and fare stay at the same point.
  ['watchtower', 'Fort guards', 'حرّاس الحصن', -485, -375, -31, -5, 180],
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
export function deliveryDistrict(region, layout = { cafes, customers }) {
  const padFootprints = {}
  const pois = [...layout.cafes, ...layout.customers].map((s) => {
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
// Sample open patches on the Mleiha height field once per visit. A single
// layout drives the order board, spawn, 3D sites, contacts and navigation.
// Quick retries deal a new route without rebuilding the terrain or meshes.
function pick(items, random) {
  return items[Math.floor(random() * items.length)]
}
function offers(pool, first, random) {
  const second = pick(
    pool.filter((c) => c !== first),
    random,
  )
  return [
    first,
    second,
    pick(
      pool.filter((c) => c !== first && c !== second),
      random,
    ),
  ]
}
export function routeRandom(seed) {
  let n = seed >>> 0
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0
    return n / 4294967296
  }
}
export function shiftBoard(route, daily = false, now = Date.now()) {
  const day = Math.floor((now + 14400000) / 86400000)
  const seed =
    route?.seed || (daily ? day : 1 + Math.floor(Math.random() * 4294967294))
  const board = new Dispatch(routeRandom(seed))
  board.seed = seed
  board.daily = daily
  board.path = route?.path || ''
  board.fixed = !!board.path || daily
  if (board.path) {
    const code = parseInt(board.path[0], 36)
    board.shop = board.cafes[Math.floor(code / 6)]
    board.first = board.customers[code % 6]
    board.offers = [board.first]
  } else if (daily) board.offers = [board.first]
  else
    board.offers.sort(
      (a, b) => distance(board.shop, a) - distance(board.shop, b),
    )
  return board
}

// Precompute straight bearings once for this layout. Keep the line the
// compass recommends clear of solid rock faces. No changes to the dune
// surface, roadside scenery, vehicles or the small stones that slow tyres.
export function deliveryLanes(board) {
  const legs = []
  for (const c of board.cafes)
    for (const p of board.customers) {
      const x = p.x - c.x,
        z = p.z - c.z
      legs.push({
        c,
        x,
        z,
        inv: 1 / (x * x + z * z),
        minX: Math.min(c.x, p.x),
        minZ: Math.min(c.z, p.z),
        maxX: Math.max(c.x, p.x),
        maxZ: Math.max(c.z, p.z),
      })
    }
  return (x, z, r = 0) => {
    const reach = 9 + 1.32 * r
    for (let i = 0; i < legs.length; i++) {
      const l = legs[i]
      if (
        x < l.minX - reach ||
        x > l.maxX + reach ||
        z < l.minZ - reach ||
        z > l.maxZ + reach
      )
        continue
      const dx = x - l.c.x,
        dz = z - l.c.z
      const t = Math.max(0, Math.min(1, (dx * l.x + dz * l.z) * l.inv))
      if ((dx - t * l.x) ** 2 + (dz - t * l.z) ** 2 < reach * reach) return true
    }
    return false
  }
}

export class Dispatch {
  constructor(random = Math.random) {
    this.random = random
    const offset = (width) => Math.round((random() * 2 - 1) * width)
    const move = (s, x, z) => ({
      ...s,
      x: s.x + offset(x),
      z: s.z + offset(z),
    })
    this.cafes = [
      move(cafes[0], 9, 12),
      move(cafes[1], 28, 18),
      move(cafes[2], 33, 19),
      move(cafes[3], 12, 6),
    ]
    this.customers = [
      move(customers[0], 10, 9),
      move(customers[1], 12, 10),
      move(customers[2], 28, 10),
      move(customers[3], 32, 12),
      move(customers[4], 30, 18),
      move(customers[5], 10, 7),
    ]
    this.onLane = deliveryLanes(this)
    this.deal()
  }
  deal() {
    this.shop = pick(
      this.cafes.filter((c) => c !== this.shop),
      this.random,
    )
    const pool = this.customers.filter((c) => c !== this.first)
    // Always include a manageable opening drive, plus two wildcard fares.
    const nearby = pool.filter((c) => distance(this.shop, c) <= 500)
    this.offers = offers(
      pool,
      pick(nearby.length ? nearby : pool, this.random),
      this.random,
    )
    this.first = this.offers[0]
  }
  get start() {
    const { x, z } = this.shop
    return { x, z, yaw: Math.atan2(this.first.x - x, this.first.z - z) }
  }
}

const clamp = (x, l = 0, h = 1) => Math.max(l, Math.min(h, x))
// Snapshot the car when a ring activates. Neither driving away nor cycling
// the next fare can extend the deadline. Prices stay as quoted on the board.
function leg(from, target, timePercent) {
  const metres = Math.round(distance(from, target))
  // Scale the original quote once, including its starting allowance.
  // Keep tenths of a second even though the HUD counts down in whole seconds.
  return {
    metres,
    due: (Math.ceil(7 + metres / 16) * timePercent) / 100,
  }
}
export function ticket(shop, place, from = shop, timePercent = 100) {
  return {
    place,
    ...leg(from, place, timePercent),
    fee:
      place.base +
      5 * Math.round((Math.round(distance(shop, place)) - 190) / 20),
  }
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
  score = 0
  distance = 0
  streak = 0
  bestStreak = 0
  delivered = 0
  replacements = 0
  lost = 0
  totalTea = 0
  spills = 0
  status = 'ready'
  repairTime = 0
  event = null
  scale = 1
  constructor(dispatch = new Dispatch(), from = dispatch.start) {
    super()
    this.seed = dispatch.seed
    this.daily = dispatch.daily
    this.fixed = dispatch.fixed
    this.itinerary = dispatch.path || ''
    this.path = ''
    this.perfect = 0
    this.spillCost = 0
    this.random = dispatch.seed
      ? routeRandom(dispatch.seed ^ 0x3412)
      : dispatch.random
    this.cafes = dispatch.cafes
    this.customers = dispatch.customers
    this.visits = new Map()
    this.pickup = dispatch.shop
    this.collect(from, dispatch.first)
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
  // A successful handoff advances the difficulty for both the café and
  // the next customer. The tenth delivery finishes the shift.
  get timePercent() {
    return Math.max(0, 100 - 10 * this.delivered)
  }
  get secondsLeft() {
    return Math.max(0, Math.ceil(this.left - 1e-7))
  }
  get tip() {
    return this.secondsLeft * 2
  }
  get value() {
    return this.order
      ? Math.round(
          (this.order.fee *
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
    return this.leg.due ? clamp(this.left / this.leg.due) : 0
  }
  notify(type, details = {}) {
    this.event = { type, at: this.time, ...details }
  }
  start() {
    if (this.status === 'ready') this.status = 'running'
  }
  // Prefer the least visited sites, breaking ties randomly. Only a committed
  // order counts, so looking at other offers never consumes a destination.
  draw(pool) {
    const count = (s) => this.visits.get(s) || 0
    const fewest = Math.min(...pool.map(count))
    return pick(
      pool.filter((s) => count(s) === fewest),
      this.random,
    )
  }
  assign(route) {
    // Only the current destination has a countdown. Allow a full first
    // recovery route, but repeated spills cannot renew the same order.
    if (this.replacements > 1) route.due = Math.min(route.due, this.left)
    this.leg = route
    this.left = route.due
  }
  collect(from, customer) {
    this.shop = this.pickup
    this.visits.set(this.shop, (this.visits.get(this.shop) || 0) + 1)
    this.visits.set(customer, (this.visits.get(customer) || 0) + 1)
    this.order = ticket(this.shop, customer, from, this.timePercent)
    this.path += (
      6 * this.cafes.indexOf(this.shop) +
      this.customers.indexOf(customer)
    )
      .toString(36)
      .toUpperCase()
    this.assign(this.order)
    this.fill()
    this.tricks = 0
    this.pickup = null
    this.repaired = false
    this.notify('pickup')
  }
  choose() {
    if (!this.fixed && this.status === 'running' && !this.order && !this.towing)
      this.choice = (this.choice + 1) % this.options.length
  }
  returnToCafe(p, cancelled) {
    const previous = cancelled || this.order.place
    this.replacements = cancelled ? this.replacements + 1 : 0
    this.order = null
    const digit = this.itinerary[this.path.length]
    const code = digit ? parseInt(digit, 36) : -1
    const reference = this.daily ? previous : p
    this.pickup =
      code >= 0
        ? this.cafes[Math.floor(code / 6)]
        : this.draw(
            this.cafes.filter(
              (c) => c !== this.shop && distance(reference, c) > 100,
            ),
          )
    this.assign(leg(p, this.pickup, this.timePercent))
    this.tea = this.risk = this.wave = this.crest = this.tilt = this.surge = 0
    const pool = this.customers.filter((c) => c !== previous)
    const choices = offers(pool, this.draw(pool), this.random)
    this.options = (code >= 0 ? [this.customers[code % 6]] : choices).map((c) =>
      ticket(this.pickup, c, this.pickup, this.timePercent),
    )
    this.choice = 0
    this.repaired = false
  }
  tow() {
    if (this.towing || this.status !== 'running') return
    this.towing = true
    this.perfect = 0
    this.streak = 0
    this.cancelled = this.order?.place
    if (this.order) {
      this.lost++
      this.order = null
      this.tea = this.risk = this.splash = 0
    }
    this.repairTime = 0
    this.notify('tow')
  }
  resume(p) {
    if (!this.towing || this.status !== 'running') return
    this.towing = false
    // Assign a new destination only once the car is back on its wheels.
    // Crashing on the way to a café cannot reroll it or reset its timer.
    if (this.cancelled) this.returnToCafe(p, this.cancelled)
    this.cancelled = null
    this.notify('repaired')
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
    if (this.towing) return
    if (wear.health <= 0) return this.tow()
    this.distance += s.speed * dt
    const upright = !s.rolled && !s.rollover && !s.airborne
    if (
      upright &&
      wear.health <= 85 &&
      !this.repaired &&
      s.speed < 1.8 &&
      this.left > 4 &&
      this.cafes.some((c) => distance(c, p) <= radius)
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
      if (upright && distance(this.pickup, p) <= radius)
        this.collect(p, this.next.place)
      return
    }
    const tea = this.tea
    const lost = this.motion(dt, s)
    if (lost) {
      this.spills++
      const after = this.tea
      this.tea = tea
      const before = this.value
      this.tea = after
      const cost = before - this.value
      this.spillCost += cost
      this.notify('spill', { loss: lost, cost, reason: this.cause })
      if (!this.tea) {
        this.perfect = 0
        this.streak = 0
        this.lost++
        this.returnToCafe(p, this.order.place)
        this.notify('empty', { reason: this.cause })
        return
      }
    } else if (s.clean && !this.tricks) {
      this.tricks = 30
      this.notify('jump')
    }
    if (upright && distance(this.target, p) <= radius) {
      const full = this.tea === 1
      this.perfect = full ? this.perfect + 1 : 0
      const bonus = Math.min(150, 30 * Math.max(0, this.perfect - 1))
      const cash = this.value + bonus
      this.delivered++
      this.score += cash
      this.totalTea += this.percent
      this.streak = this.tea >= 0.75 ? this.streak + 1 : 0
      this.bestStreak = Math.max(this.bestStreak, this.streak)
      if (this.timePercent === 0) {
        // Pay the final fare before showing the result. No eleventh order.
        this.status = 'complete'
        this.left = 0
        this.order = null
      } else this.returnToCafe(p)
      this.notify('paid', { cash, full, bonus })
    }
  }
}
