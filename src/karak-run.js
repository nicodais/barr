// The clock follows unpaused wall time. Each sample of motion drives both
// the glass and the spill gauge, including on high-refresh displays.
export const duration = 60
export const dangerLine = 0.73
const focusSeconds = 0.78
const focusCooldown = 7
export const rules = (course) =>
  course
    ? { rush: 45, triple: 30, medals: [500, 700, 900] }
    : { rush: 65, triple: 45, medals: [750, 1100, 1450] }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
export class KarakRun {
  constructor(course = false) {
    this.course = course
    this.rules = rules(course)
    this.status = 'ready'
    this.time =
      this.distance =
      this.tilt =
      this.wave =
      this.rate =
      this.splash =
        0
    this.tea = 1
    this.surge = this.surgeRate = this.crest = this.crestRate = 0
    this.splashSide = 0
    this.focus = this.wait = this.redline = this.saves = this.peakBank = 0
    this.risk = this.streak = this.bank = this.banks = this.lost = 0
    this.spills = this.cool = this.grace = 0
    this.locked = false
    this.cause = ''
    this.losses = {}
    this.event = null
    this.relocate()
  }
  relocate() {
    this.x = this.z = this.heading = this.speed = this.pitch = null
    this.air = this.jolt = 0
    // A reset must never turn a failed push into a successful bank.
    if (this.pending) this.forfeit()
    this.streak = this.cool = this.redline = this.focus = 0
    this.surge = this.surgeRate = this.crest = this.crestRate = 0
  }
  start() {
    if (this.status === 'ready') this.status = 'running'
  }
  get metres() {
    return Math.floor(this.distance + 1e-8)
  }
  get percent() {
    return Math.max(0, Math.ceil(100 * this.tea - 1e-8))
  }
  get score() {
    return this.metres + this.bank
  }
  get pending() {
    return Math.floor(
      this.streak +
        Math.max(0, this.streak - this.rules.triple) +
        this.redline +
        1e-8,
    )
  }
  get scale() {
    if (this.focus <= 0 || this.status !== 'running') return 1
    // Ease the fixed-step accumulator into half speed, while the 60 second
    // clock, input updates and recovery decisions stay on real time.
    const f = clamp(
      Math.min((focusSeconds - this.focus) / 0.1, this.focus / 0.24),
      0,
      1,
    )
    return 1 - 0.54 * f * f * (3 - 2 * f)
  }
  get multiplier() {
    if (this.streak >= this.rules.triple && this.risk >= dangerLine) return 4
    return this.streak >= this.rules.triple ? 3 : this.streak > 0 ? 2 : 1
  }
  get topCause() {
    let which = ''
    for (const key of Object.keys(this.losses))
      if (!which || this.losses[key] > this.losses[which]) which = key
    return which
  }
  get medal() {
    const [bronze, silver, gold] = this.rules.medals
    return this.score >= gold
      ? 3
      : this.score >= silver
        ? 2
        : this.score >= bronze
          ? 1
          : 0
  }
  forfeit() {
    const amount = this.pending
    this.lost += amount
    this.streak = this.redline = 0
    return amount
  }
  cash() {
    const amount = this.pending
    if (amount > 0) {
      this.bank += amount
      this.banks++
      const saved = this.redline >= 1
      if (saved) this.saves++
      this.peakBank = Math.max(this.peakBank, amount)
      this.event = { type: 'bank', at: this.time, amount, saved }
    }
    this.streak = this.redline = this.focus = 0
    this.locked = false
  }
  spill(amount, reason) {
    const before = this.percent
    this.tea = Math.max(0, this.tea - amount)
    if (this.tea < 1e-8) this.tea = 0
    const loss = before - this.percent
    this.spills++
    this.losses[reason] = (this.losses[reason] || 0) + loss
    this.event = {
      type: 'spill',
      at: this.time,
      reason,
      loss,
      amount: this.forfeit(),
    }
    this.risk = 0.2
    this.grace = 1.25
    this.splash = 1
    // The spray stays on its original rim through the countersteer.
    this.splashSide = this.tilt + this.rate * 0.048 >= 0 ? -1 : 1
    this.focus = 0
    this.locked = true
    this.cool = 0
  }
  advance(seconds, s) {
    if (this.status !== 'running' || seconds <= 0) return
    const elapsed = Math.min(duration - this.time, seconds)
    const dt = Math.min(0.25, seconds)
    const span = Math.min(dt, elapsed)
    const interval = Math.max(0.004, s.physicsSeconds ?? dt)
    const motionScale = this.scale
    this.focus = Math.max(0, this.focus - elapsed)
    this.wait = Math.max(0, this.wait - elapsed)
    const wasRisk = this.risk
    const moved = this.x === null ? 0 : Math.hypot(s.x - this.x, s.z - this.z)
    const cut = moved > dt * 100 + 0.6
    const delta = this.heading === null || cut ? 0 : s.heading - this.heading
    const turn = Math.atan2(Math.sin(delta), Math.cos(delta))
    const lateral = clamp((s.speed * turn) / interval / 9.81, -2.4, 2.4)
    const accel =
      this.speed === null || cut
        ? 0
        : clamp((s.speed - this.speed) / interval / 9.81, -1.6, 1.6)
    this.x = s.x
    this.z = s.z
    this.heading = s.heading
    this.speed = s.speed
    const load =
      this.pitch === null || cut || s.airborne
        ? 0
        : Math.min(
            1.65,
            (Math.abs(s.pitch - this.pitch) * s.speed) / (9.81 * interval),
          )
    this.pitch = s.pitch
    this.jolt += (load - this.jolt) * (1 - Math.exp(-dt * 10))
    const bump = Math.max(0, this.jolt - 0.47) * (this.course ? 1 : 0.52)
    const flight = this.air
    this.air = s.airborne ? this.air + dt : 0
    const impact =
      s.airborne || this.time < 0.55
        ? 0
        : Math.max(s.impact, clamp((flight - 0.14) * 0.46, 0, 1))
    const kick = Math.max(0, impact - 0.18)
    const lean = clamp(
      Math.sin(s.roll) + lateral * 0.67 + Math.sin(s.slip) * 0.48,
      -1.7,
      1.7,
    )
    const pitch = Math.abs(Math.sin(s.pitch)) * 0.92 + Math.abs(accel) * 0.34
    // Longitudinal load and a faster, symmetric wave track separate motion.
    // Avoid sampling either spring more slowly than 90 Hz on low-end phones.
    const surgeLoad = s.airborne
      ? 0
      : clamp(Math.sin(s.pitch) * 0.8 + accel * 0.58, -1.25, 1.25)
    this.crestRate += kick * 9
    this.splash *= Math.exp(-dt * 4)
    this.wave = Math.min(1.45, this.wave + kick * 1.4)
    this.rate += kick * (this.tilt < 0 ? -6 : 6)
    const kph = s.speed * 3.6
    const fast = kph >= this.rules.rush
    const gain =
      ((this.course
        ? Math.max(0, (s.progress ?? this.distance) - this.distance)
        : cut
          ? 0
          : moved) *
        elapsed) /
      seconds
    this.distance += gain
    this.time =
      this.time + elapsed >= duration - 1e-8 ? duration : this.time + elapsed
    const eligible = fast && !this.locked && !cut
    const beforeStreak = this.streak
    if (eligible) this.streak += gain

    // Risk is visible before tea is lost. A fast straight builds it slowly;
    // hard steering, a rough approach or a jump can use up the margin quickly.
    const easing = s.lift && accel < -0.04 && !s.airborne
    const speedLoad = fast
      ? (0.135 + 0.19 * clamp((kph - this.rules.rush) / 40, 0, 1.65)) *
        (easing ? 0.32 : 1)
      : 0
    const skid = Math.max(0, Math.abs(s.slip) - 0.22) * Math.min(1, s.speed / 9)
    const air = Math.min(0.65, this.air * 0.54)
    // During the near-spill reprieve, advance the load on the liquid with
    // the vehicle. Wall time still elapses and untravelled metres never count.
    const n = Math.ceil(span * 90),
      h = (span * motionScale) / n
    let rise = 0
    for (let i = 0; i < n; i++) {
      this.rate += ((lean - this.tilt) * 87 - this.rate * 6.3) * h
      this.tilt = clamp(this.tilt + this.rate * h, -2, 2)
      this.surgeRate +=
        ((surgeLoad - this.surge) * 83 - this.surgeRate * 6.5) * h
      this.surge = clamp(this.surge + this.surgeRate * h, -1.4, 1.4)
      const crestLoad =
        this.rate * this.rate * 0.0045 +
        this.surgeRate * this.surgeRate * 0.005 +
        bump * 0.19
      this.crestRate +=
        ((crestLoad - this.crest) * 258 - this.crestRate * 7) * h
      this.crest = clamp(this.crest + this.crestRate * h, -0.58, 0.76)
      this.wave *= Math.exp(-3.6 * h)
      const motion =
        Math.hypot(this.tilt, pitch) +
        this.wave * 0.65 +
        bump * 0.42 +
        Math.abs(this.rate) * 0.024
      const load = Math.max(0, motion - (this.course ? 0.32 : 0.37))
      const stress = speedLoad + air + load * 0.68 + skid * 0.61 + bump * 0.31
      // A controlled lift or steady driving lowers the gauge. A rough
      // corner can still fill it below the speed threshold.
      rise +=
        h *
        (stress -
          (fast || s.airborne ? 0 : clamp(0.43 - stress * 1.15, 0, 0.43)))
    }
    this.cause =
      kick > 0.16 || this.wave > 0.43
        ? 'landing'
        : air > 0.18
          ? 'air'
          : bump > 0.25
            ? 'bumps'
            : skid > 0.18
              ? 'slide'
              : Math.abs(this.tilt) > 0.42 || Math.abs(lateral) > 0.78
                ? Math.abs(Math.sin(s.roll)) > Math.abs(lateral) * 0.67
                  ? 'slope'
                  : 'turn'
                : accel < -0.8
                  ? 'brake'
                  : speedLoad
                    ? 'speed'
                    : Math.abs(Math.sin(s.pitch)) > 0.26
                      ? 'slope'
                      : 'turn'
    // One bad landing should leave time to recover. Direct collisions
    // and rollovers still count during the grace interval.
    this.grace = Math.max(0, this.grace - span)
    this.rising = (rise > 0 || kick > 0.05) && !this.grace
    this.risk = clamp(
      this.risk + (this.grace ? Math.min(0, rise) : rise + kick * 1.35),
      0,
      1,
    )
    // Count only the portion of the segment inside both the third tier
    // and the red zone. A sharp hit cannot give retroactive bonus distance.
    if (eligible && gain > 0 && this.streak > this.rules.triple) {
      let start = clamp((this.rules.triple - beforeStreak) / gain, 0, 1)
      let end = 1
      if (wasRisk < dangerLine) {
        if (this.risk <= dangerLine || kick > 0.05) end = 0
        else
          start = Math.max(
            start,
            (dangerLine - wasRisk) / (this.risk - wasRisk),
          )
      } else if (this.risk < dangerLine) {
        end = (wasRisk - dangerLine) / (wasRisk - this.risk)
      }
      this.redline += gain * Math.max(0, end - start)
    }
    if (s.flipped || Math.abs(s.roll) > 1.67) this.spill(1, 'roll')
    else if (this.course && s.penalty)
      this.spill(s.penalty, s.reason || 'barrier')
    else if (this.risk >= 1) this.spill(0.14, this.cause)
    else {
      if (
        wasRisk < 0.8 &&
        this.risk >= 0.8 &&
        this.wait === 0 &&
        this.streak > 0 &&
        !s.airborne &&
        this.time < duration - 1
      ) {
        this.focus = focusSeconds
        this.wait = focusCooldown
      }
      this.cool = fast || s.airborne ? 0 : this.cool + span
      if (this.cool >= 0.16 && (this.streak || this.locked)) this.cash()
    }
    if (this.tea <= 0) this.status = 'empty'
    else if (this.time >= duration) {
      // The buzzer is a final chance to finish on a daring sprint.
      this.cash()
      this.status = 'timeout'
    }
  }
}
