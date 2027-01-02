// Scored free driving. All thresholds use the fixed physics time step and
// horizontal travel, including the distances shown during an unfinished move.
export const bankWindow = 3.25
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(v, b))
export const scoreBook = () => ({
  points: 0,
  air: 0,
  drift: 0,
  carve: 0,
  dive: 0,
  speed: 0,
  links: 0,
  switches: 0,
  landings: 0,
})
export const targets = {
  liwa: [
    ['air', 35],
    ['drift', 25],
    ['links', 4],
    ['points', 5300],
  ],
  badayer: [
    ['drift', 25],
    ['air', 19],
    ['carve', 34],
    ['points', 3650],
  ],
  fossilrock: [
    ['drift', 17],
    ['switches', 1],
    ['links', 3],
    ['points', 3100],
  ],
  lahbab: [
    ['speed', 122],
    ['air', 18],
    ['drift', 35],
    ['points', 3150],
  ],
}
export function earned(region, book) {
  return (targets[region] || []).reduce(
    (n, [key, goal]) => n + Number(book[key] >= goal),
    0,
  )
}
export function applyRecord(region, book, result) {
  const won = (targets[region] || []).filter(
    ([k, goal]) => book[k] < goal && result[k] >= goal,
  )
  const best = result.points > book.points
  let dirty = false
  for (const key of Object.keys(book))
    if (result[key] > book[key]) {
      book[key] = result[key]
      dirty = true
    }
  return { best, won, dirty }
}

const resetRun = () => ({
  distance: 0,
  time: 0,
  linked: false,
  gap: 0,
  side: 0,
  tag: '',
})
const clear = (m) => {
  m.distance = m.time = m.gap = m.side = 0
  m.signature = m.linked = false
  m.tag = ''
}
const driftThreshold = 3.6
export class Line {
  constructor(notify = () => {}) {
    this.notify = notify
    this.time = 0
    this.x = NaN
    this.z = NaN
    this.run = resetRun()
    this.clear()
  }
  get points() {
    return Math.round(this.base * this.multiplier)
  }
  get progress() {
    return clamp(this.left / bankWindow)
  }
  clear() {
    this.left = this.base = this.stopped = this.links = 0
    this.multiplier = 1
    this.record = scoreBook()
    this.special = ''
    this.showUntil = 0
    this.variety = 0
    this.closeCalls = 0
    this.last = this.label = ''
    this.previousEnd = -Infinity
    this.lastDrift = 0
    this.lastTurn = -Infinity
    this.launch = null
    this.rolling = null
    this.display = 0
    this.started = 0
    this.spotlight = 0
    this.highlightWeight = 0
    this.directionUntil = -1
    this.fastAwarded = false
    this.lastAction = ''
    clear(this.run)
  }
  reset(reason = 'reset') {
    const lost = this.points
    this.clear()
    this.x = NaN
    this.z = NaN
    if (lost) this.notify({ type: 'lost', reason, points: lost })
  }
  bank() {
    const result = this.record
    result.points = this.points
    result.links = this.links
    const final = {
      type: 'bank',
      result,
      points: result.points,
      links: this.links,
      multiplier: this.multiplier,
      start: this.started,
      highlight: this.spotlight,
      end: this.time,
    }
    this.clear()
    if (final.points) this.notify(final)
  }
  stunt(label, points) {
    this.base += points
    this.special = label
    this.showUntil = this.time + 1.45
    this.left = bankWindow
    this.spotlight = this.time
    this.notify({
      type: 'move',
      label,
      links: this.links,
      multiplier: this.multiplier,
    })
  }
  closeCall() {
    if (!this.base) this.link('pass')
    if (++this.closeCalls <= 3) this.stunt('pass', 125)
  }
  link(kind, side = 0) {
    const switchback =
      kind === 'drift' &&
      side !== this.lastDrift &&
      this.lastDrift &&
      this.time - this.lastTurn < 2.5
    // Never farm multipliers by holding the gas through a series of
    // crests. A link must involve a new steering manoeuvre or reverse
    // an intentional slide. A long straight can only award speed once.
    const fast = kind === 'speed'
    const repeat = this.lastAction === kind && !switchback
    if (!this.base) {
      this.started = this.time
      this.links = 1
    } else if (!fast && (!repeat || this.time - this.previousEnd > 0.85)) {
      this.links++
      if (!repeat && this.lastAction)
        this.multiplier = Math.min(4, this.multiplier + (switchback ? 1 : 0.5))
    }
    if (kind === 'drift') {
      this.lastDrift = side
      if (switchback) {
        this.record.switches++
        this.base += 190
      }
    }
    if (kind === 'carve' && this.lastAction === 'drift') this.stunt('wall', 135)
    if (kind === 'air' && this.lastAction === 'carve') this.stunt('crest', 190)
    if (!fast) {
      const mask = { air: 1, carve: 2, drift: 4, dive: 8, pass: 16 }[kind]
      if (mask && !(this.variety & mask)) {
        if (this.variety && this.variety & (this.variety - 1))
          this.stunt('triple', 240)
        this.variety |= mask
      }
    }
    if (!fast) this.lastAction = kind
    this.last = kind
    this.label = switchback ? 'switches' : kind
    this.left = bankWindow
    this.notify({
      type: 'move',
      label: this.label,
      multiplier: this.multiplier,
      links: this.links,
    })
  }
  post(kind, value, amount, weight) {
    this.base += Math.max(0, amount)
    this.left = bankWindow
    this.previousEnd = this.time
    this.display = value
    this.record[kind] = Math.max(this.record[kind], value)
    if (weight >= this.highlightWeight) {
      this.spotlight = this.time
      this.highlightWeight = weight
    }
  }
  airborne(t, x, z, dt) {
    if (!this.launch && t.forwardSpeed > 6)
      this.launch = { x, z, time: 0, metres: 0, linked: false }
    const a = this.launch
    if (!a) return
    a.time += dt
    const d = Math.hypot(x - a.x, z - a.z)
    if (a.time < 0.23 || d < 3.65) return
    clear(this.run)
    if (!a.linked) {
      this.link('air')
      a.linked = true
      this.rolling = null
    }
    const start = a.metres ? dt : a.time
    const distancePoints = (x) =>
      Math.min(x, 32) * 8 + Math.max(0, x - 32) * 3.8
    this.post(
      'air',
      d,
      distancePoints(d) - distancePoints(a.metres) + start * 56,
      1.4 + d / 21,
    )
    a.metres = d
  }
  landing(t, dt) {
    if (this.launch) {
      if (this.launch.linked) {
        const d = this.launch.metres
        if (d >= 8) this.rolling = { time: 0, grip: 0, length: d }
      }
      this.launch = null
    }
    const r = this.rolling
    if (!r) return
    r.time += dt
    // Give the dampers time to compress. Allow two-wheel first contact,
    // but wait for a straight, supported run-out before crediting a landing.
    if (
      t.forwardSpeed > 5 &&
      t.wheelsOnGround >= 3 &&
      Math.abs(t.slipAngle) < 0.35 &&
      Math.abs(t.rollAngle) < 0.79
    )
      r.grip += dt
    if (
      t.forwardSpeed < -5 &&
      t.wheelsOnGround >= 3 &&
      Math.abs(t.rollAngle) < 0.62 &&
      !t.rolledOver
    )
      r.reverse = (r.reverse || 0) + dt
    if (r.reverse >= 0.19) {
      this.rolling = null
      this.record.landings++
      this.stunt('reverse', 390)
      return
    }
    if (r.grip >= 0.19) {
      this.rolling = null
      this.record.landings++
      this.base += 64 + Math.round(Math.min(r.length, 60) * 1.44)
      this.left = bankWindow
      if (this.last === 'air') {
        this.label = 'landings'
        this.display = r.length
      }
      this.notify({ type: 'land', label: 'landings', distance: r.length })
    } else if (r.time > 0.59) this.rolling = null
  }
  ground(t, ds, dt) {
    const a = Math.abs(t.slipAngle),
      roll = Math.abs(t.rollAngle)
    const forward = t.forwardSpeed > 5 && t.speedKph > 29
    const directed = this.time <= this.directionUntil
    let tag = '',
      side = 0,
      min = 0,
      unit = 0
    if (
      forward &&
      (directed || this.run.tag === 'drift') &&
      a > 0.209 &&
      a < 1.42
    ) {
      tag = 'drift'
      min = driftThreshold
      unit = 17 + Math.min(14, a * 19)
      side = Math.sign(t.slipAngle)
    } else if (
      forward &&
      directed &&
      t.speedKph > 39 &&
      roll > 0.284 &&
      roll < 1.15
    ) {
      tag = 'carve'
      min = 8
      unit = 8.75 + roll * 7.5
    } else if (
      forward &&
      directed &&
      t.speedKph > 55 &&
      t.pitchAngle < -0.237 &&
      t.verticalSpeed < -3.2
    ) {
      tag = 'dive'
      min = 14
      unit = 4.6
    } else if (forward && !this.fastAwarded && t.speedKph >= 121) {
      tag = 'speed'
      min = 29
      unit = 1.65
    }
    const m = this.run
    if (!tag) {
      if ((m.gap += dt) > 0.18) clear(m)
      return
    }
    if (tag !== m.tag || side !== m.side) {
      clear(m)
      m.tag = tag
      m.side = side
    }
    m.gap = 0
    m.time += dt
    m.distance += ds
    if (m.distance < min) return
    const first = !m.linked
    if (first) {
      this.link(tag, side)
      m.linked = true
    }
    if (tag === 'speed') this.fastAwarded = true
    if (tag === 'drift') this.lastTurn = this.time
    // Straight downhill speed earns an accessible opening move. A very
    // long run cannot keep the timer alive indefinitely without a new move.
    const cap =
      tag === 'speed' ? 132 : tag === 'dive' ? 180 : tag === 'carve' ? 225 : 325
    if (m.distance > cap) return
    const delta = first ? m.distance : ds
    const value = tag === 'speed' ? t.speedKph : m.distance
    const weight =
      tag === 'drift'
        ? 1.3 + m.distance / 19
        : tag === 'carve'
          ? 1 + m.distance / 47
          : 0.5 + m.distance / 400
    const risk = 1 + 0.35 * clamp((t.speedKph - 61) / 86)
    this.post(tag, value, (first ? 30 : 0) + unit * delta * risk, weight)
    if (!m.signature && tag === 'carve' && m.distance > 16 && roll > 0.52) {
      m.signature = true
      this.stunt('wall', 175)
    }
  }
  tick(t, x, z, dt, input) {
    if (!(dt > 0 && dt <= 0.12 && Number.isFinite(x + z))) return
    this.time += dt
    if (
      (Math.abs(input?.steer || 0) > 0.092 || input?.handbrake > 0.18) &&
      !t.airborne
    )
      this.directionUntil = this.time + 0.92
    const ds = Number.isFinite(this.x) ? Math.hypot(x - this.x, z - this.z) : 0
    this.x = x
    this.z = z
    if (t.rolledOver || Math.abs(t.rollAngle) > 1.57) {
      this.reset('roll')
      return
    }
    if (ds > Math.max(2, dt * (t.speedKph / 3.6 + 20))) {
      this.reset('reset')
      return
    }
    if (t.airborne) this.airborne(t, x, z, dt)
    else {
      this.landing(t, dt)
      this.ground(t, ds, dt)
    }
    if (!this.base) return
    if (t.forwardSpeed > 1 && !t.airborne)
      this.record.speed = Math.max(this.record.speed, t.speedKph)
    this.stopped = t.speedKph < 6 && !t.airborne ? this.stopped + dt : 0
    this.left = Math.max(0, this.left - dt)
    if (!t.airborne && (this.left <= 0 || this.stopped > 0.46)) this.bank()
  }
}

// One instance per drive. The host supplies a book on region change and
// consumes events. The simulation can bank a line with no HUD or storage.
export class DriveScore {
  constructor(emit = () => {}) {
    this.line = new Line((event) => {
      if (!this.area) return
      if (event.type === 'bank') {
        const result = applyRecord(this.area, this.book, event.result)
        Object.assign(event, result, { medals: earned(this.area, this.book) })
      }
      emit(event, this.area, this.book)
    })
  }
  select(area, book) {
    if (this.area === area) return
    this.line.clear()
    this.line.x = this.line.z = NaN
    this.area = area
    this.book = area ? (book ?? scoreBook()) : null
  }
  step(t, x, z, dt, input) {
    if (this.area) this.line.tick(t, x, z, dt, input)
  }
  reset(rolled) {
    this.line.reset(rolled ? 'roll' : 'reset')
  }
}
