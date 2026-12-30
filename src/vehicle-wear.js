import { damageIcon } from './damage-icon.js'
// One sample per Rapier step. Use the incoming velocity along the contact
// normal. A fast descent matching the grade is still a soft landing.
const clamp = (x, l = 0, h = 1) => Math.max(l, Math.min(h, x))
export class Wear {
  constructor() {
    this.repair()
    this.reseat()
  }
  repair() {
    this.shocks = this.motor = this.shell = 0
    this.health = 100
    this.part = ''
    this.power = 1
    this.notice = 0
  }
  reseat() {
    this.time = this.air = this.cool = this.stable = 0
    this.rolled = false
    this.vx = this.vy = this.vz = 0
    this.hit = this.across = this.along = 0
    this.rollover = this.crash = this.clean = false
  }
  hitPart(part, points) {
    const loss = Math.round(points)
    this[part] += loss
    this.health = Math.max(0, this.health - loss)
    this.power =
      1 - 0.31 * clamp(this.motor / 55) - 0.09 * clamp(this.shell / 50)
    this.part = part
    this.notice = 1.8
    this.cool = 0.55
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
      this.hitPart('shell', 28 + Math.min(14, this.speed * 0.52))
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
            clamp(5 + (speed - 6.35) * 3.5 + awkward * 12, 5, 45),
          )
      }
      const strike = Math.hypot(a, b)
      if (strike > 4.2 && this.cool === 0) {
        this.crash = true
        this.hit = clamp(strike / 15)
        this.hitPart(
          a < -Math.abs(b) ? 'motor' : 'shell',
          clamp(2.05 * (strike - 2), 5, 55),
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

// Applied to the rigid coachwork, never the wheel mounts. Each patch is
// reversible and anchored to the original local positions. No new draws.
export function coachwork(frame) {
  const rest = new Map()
  return (wear) => {
    for (const m of frame.children) {
      if (
        !m.isMesh ||
        m.position.lengthSq() > 0 ||
        Math.abs(m.quaternion.w) < 0.99999
      )
        continue
      const p = m.geometry.attributes.position
      if (!p || p.isInterleavedBufferAttribute) continue
      if (wear.health === 100) {
        if (rest.has(p)) {
          p.array.set(rest.get(p))
          p.needsUpdate = true
        }
        continue
      }
      if (!rest.has(p)) rest.set(p, p.array.slice())
      const original = rest.get(p)
      for (let i = 0; i < p.count; i++) {
        const x = original[3 * i],
          y = original[3 * i + 1],
          z = original[3 * i + 2]
        const roof = clamp((y - 0.52) * 1.42) * clamp(wear.shell / 60)
        const nose = clamp((z - 1.24) * 0.88) * clamp(wear.motor / 55)
        const sill = clamp((-y - 0.05) * 2) * clamp(wear.shocks / 60)
        if (roof === 0 && nose === 0 && sill === 0) continue
        const buckle =
          0.68 + 0.22 * Math.sin(5 * x + 3 * z) + 0.1 * Math.cos(9 * z)
        p.setXYZ(
          i,
          x * (1 - 0.052 * roof * buckle),
          y + (0.062 * sill - 0.17 * roof + 0.067 * nose) * buckle,
          z - 0.19 * nose * buckle,
        )
      }
      p.needsUpdate = true
    }
    if (wear.health === 100) rest.clear()
  }
}

export function vehicleWear(g, tr) {
  const wear = new Wear()
  let view,
    sculpt,
    last = 100,
    region = g.settings.region,
    oldController
  const car = g.vehicle
  const { element, meter, value, respawn } = g.damageHud
  const label = element.firstElementChild
  meter.remove()
  const icon = damageIcon(element, tr)
  const warning = tr('Tow at 100%', 'سحب عند ١٠٠٪')
  label.className = 'tow-warning'
  label.textContent = warning
  respawn.dir = 'auto'
  const title = document.createElement('strong')
  const timer = document.createElement('b')
  const cost = document.createElement('small')
  title.textContent = tr('100% damage · Towing', 'ضرر ١٠٠٪ · سحب المركبة')
  respawn.replaceChildren(title, timer, cost)
  const e = g.extreme
  const text = {
    shocks: tr('Suspension', 'التعليق'),
    shell: tr('Body', 'الهيكل'),
    motor: tr('Engine', 'المحرّك'),
  }
  const reset = () => {
    wear.repair()
    wear.reseat()
  }
  const restart = g.restartRun.bind(g)
  g.restartRun = (...args) => {
    // Guard before Karak replaces its run and draws a new dispatch.
    if (e.destroyed) return
    if (!g.choosing && !g.photo.active) reset()
    return restart(...args)
  }
  const recover = car.onRecover
  car.onRecover = (...args) => {
    wear.reseat()
    recover(...args)
  }
  function apply() {
    if (
      view !== g.view ||
      oldController !== car.controller ||
      last !== wear.health
    ) {
      if (view !== g.view) {
        view = g.view
        sculpt =
          g.settings.vehicle.body === 'moto'
            ? null
            : coachwork(view.root.children[0].children[0])
      }
      if (last !== 100 || wear.health !== 100) {
        sculpt?.(wear)
        const damping = 1 - 0.26 * clamp(wear.shocks / 55)
        for (let i = 0; i < car.wheels.length; i++) {
          car.controller.setWheelSuspensionCompression(
            i,
            car.tuning.suspensionCompression * damping,
          )
          car.controller.setWheelSuspensionRelaxation(
            i,
            car.tuning.suspensionRelaxation * damping,
          )
        }
      }
      last = wear.health
      oldController = car.controller
      car.driveHealth = wear.power
    }
  }
  wear.title = () => text[wear.part]
  // The native wreck state already locks controls and
  // shifts its deadline on pause. Share it with standard driving so a
  // tow cannot step a second physics clock or spend the shift twice.
  wear.restored = () => {
    reset()
    apply()
  }
  wear.cancelTow = () => {
    if (!e.destroyed) return
    // A timed event can finish before the truck gets there. Release the
    // wreck lock before showing results, without awarding another leg.
    e.clear(performance.now())
    car.setWrecked(false)
    g.view.root.visible = true
    g.audio.setWrecked(false)
    respawn.hidden = true
    wear.restored()
  }
  wear.update = (dt, now) => {
    if (g.choosing || g.photo.active || e.destroyed) return
    if (region !== g.settings.region || g.extreme.enabled) {
      if (region !== g.settings.region || wear.health < 100) reset()
      region = g.settings.region
      apply()
      return
    }
    if (g.karak && g.karak.run.status !== 'running') return
    wear.step(dt, car.body.linvel(), g.curQuat, car.telemetry, car.wheels)
    if (wear.health === 0) {
      e.health = 0
      e.respawnAt = now + 5000
      g.karak?.tow?.()
      g.stats.reset()
      car.setWrecked(true)
      g.view.root.visible = false
      g.audio.setWrecked(true)
      for (const contact of g.visualContacts) contact.contact = false
      wear.meter(now)
      return
    }
    g.karak?.step?.(dt, wear)
    apply()
  }
  let shown = -1,
    countdown = 0
  wear.meter = (now) => {
    const damage = 100 - Math.ceil(e.enabled ? e.health : wear.health)
    const show = !g.karak && !g.choosing && !g.photo.active
    if (element.hidden === show) element.hidden = !show
    if (damage !== shown) {
      shown = damage
      icon(damage)
      label.hidden = damage < 75 || damage === 100
      value.textContent = damage + '%'
      element.classList.toggle('damage-critical', damage >= 75)
    }
    const n = e.destroyed
      ? Math.max(1, Math.ceil((e.respawnAt - now) / 1000))
      : 0
    if (n === countdown) return
    countdown = n
    respawn.hidden = !n
    if (!n) return
    timer.textContent = tr(
      'Full repair in ' + n + 's',
      'إصلاح كامل خلال ' + n + ' ث',
    )
    const run = g.karak?.run
    cost.textContent = run?.delivery
      ? run.cancelled
        ? tr(
            'Order lost · Earnings kept · Clock running',
            'فقدت الطلب · أرباحك محفوظة · الوقت مستمر',
          )
        : tr('Earnings kept · Clock running', 'أرباحك محفوظة · الوقت مستمر')
      : g.challenge
        ? tr('Flags kept · Clock running', 'الأعلام محفوظة · الوقت مستمر')
        : run || g.settings.duneBash
          ? tr(
              'Combo lost · Banked points kept',
              'انتهت السلسلة · نقاطك محفوظة',
            )
          : tr('Returning to safe ground', 'العودة إلى مكان آمن')
  }
  return wear
}
