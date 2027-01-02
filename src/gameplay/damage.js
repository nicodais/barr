export const towDuration = 5000
// One sample per Rapier step. Use the incoming velocity along the contact
// normal. A fast descent matching the grade is still a soft landing.
const clamp = (x, l = 0, h = 1) => Math.max(l, Math.min(h, x))
export class Wear {
  constructor() {
    this.clearTow()
    this.repair()
    this.reseat()
  }
  get damping() {
    return 1 - 0.26 * clamp(this.shocks / 55)
  }
  clearTow() {
    this.towPending = false
    this.towProgress = -1
  }
  // The host owns monotonic time and adjusts the deadline over a pause.
  // Notify on the impact tick, independently of when the HUD next paints.
  beginTow(now) {
    this.towPending = true
    this.towProgress = 0
    return now + towDuration
  }
  sampleTow(now, deadline) {
    if (this.towProgress < 0) this.towPending = true
    this.towProgress = clamp(1 - (deadline - now) / towDuration)
    return this.towProgress
  }
  repair() {
    this.shocks = this.motor = this.shell = 0
    this.health = 100
    this.part = ''
    this.power = 1
    this.notice = this.recentLoss = this.cool = 0
  }
  reseat() {
    this.time = this.air = this.cool = this.stable = this.recentLoss = 0
    this.rolled = false
    this.vx = this.vy = this.vz = 0
    this.hit = this.across = this.along = 0
    this.rollover = this.crash = this.clean = false
  }
  hitPart(part, points) {
    const loss = Math.round(points)
    // A smaller jolt still moves the tea. Keep its existing debounce,
    // but leave the car, damage warning and panel geometry alone.
    this.recentLoss = (this.cool > 0 ? this.recentLoss : 0) + loss
    this.cool = 0.55
    if (loss === 0) return
    this[part] += loss
    this.health = Math.max(0, this.health - loss)
    this.power =
      1 - 0.31 * clamp(this.motor / 55) - 0.09 * clamp(this.shell / 50)
    this.part = part
    this.notice = 1.8
  }
  step(dt, v, q, t, wheels) {
    const dx = v.x - this.vx,
      dy = v.y - this.vy,
      dz = v.z - this.vz
    const fx = 2 * (q.x * q.z + q.y * q.w),
      fz = 1 - 2 * (q.y * q.y + q.x * q.x)
    const up = 1 - 2 * (q.x * q.x + q.z * q.z)
    const rx = 1 - 2 * (q.y * q.y + q.z * q.z),
      rz = 2 * (q.x * q.z - q.y * q.w)
    const landing = this.air > 0.12 && !t.airborne
    const ready = this.time > 0.6
    this.cool = Math.max(0, this.cool - dt)
    this.notice = Math.max(0, this.notice - dt)
    this.rollover = this.clean = this.crash = false
    this.hit = 0
    this.roll = t.rollAngle
    this.pitch = t.pitchAngle
    this.airborne = t.airborne
    this.speed = Math.hypot(v.x, v.z)
    // Exclude vertical changes on steep dunes from collision severity.
    const a = dx * fx + dz * fz + dy * 2 * (q.y * q.z - q.x * q.w)
    const b = dx * rx + dz * rz + dy * 2 * (q.x * q.y + q.z * q.w)
    this.along = ready ? clamp(a / (dt * 9.81), -2, 2) : 0
    this.across = ready ? clamp(b / (dt * 9.81), -2, 2) : 0
    this.stable = up > 0.68 && !t.airborne ? this.stable + dt : 0
    if (this.stable > 0.25) this.rolled = false
    if (ready && up < -0.1 && !this.rolled) {
      this.rolled = this.rollover = true
      this.hit = 1
      // One wreck can hit a bank and then tip over. Only charge the
      // difference if rolling was worse than the original impact.
      const roll = 18 + Math.min(10, this.speed * 0.4)
      const paid = this.cool > 0 ? this.recentLoss : 0
      this.hitPart('shell', Math.max(0, roll - paid))
    } else if (ready && this.cool === 0 && !this.rolled) {
      if (landing) {
        let speed = 0
        for (const w of wheels)
          if (w.contact)
            speed = Math.max(
              speed,
              -(
                w.normalX * this.vx +
                w.normalY * this.vy +
                w.normalZ * this.vz
              ),
            )
        const awkward = clamp((0.86 - up) * 1.65)
        this.hit = clamp((speed - 3.3) / 10 + awkward * 0.38)
        this.clean = this.air > 0.36 && speed < 5.25 && up > 0.86
        if (speed > 6.35)
          this.hitPart(
            'shocks',
            // Cushion the first 8 m/s into the slope, including on a
            // bank. An awkward angle only adds wear on a harder landing.
            clamp((speed - 8) * (3.6 + awkward * 1.4), 0, 25),
          )
      }
      const strike = Math.hypot(a, b)
      if (strike > 4.2 && this.cool === 0) {
        this.crash = true
        this.hit = clamp(strike / 15)
        this.hitPart(
          a < -Math.abs(b) ? 'motor' : 'shell',
          clamp(1.5 * (strike - 6), 0, 34),
        )
      }
    }
    this.vx = v.x
    this.vy = v.y
    this.vz = v.z
    this.air = t.airborne ? this.air + dt : 0
    this.time += dt
  }
}
