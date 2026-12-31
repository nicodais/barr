import { Vector3, Quaternion } from 'three/webgpu'

// Only transforms, ground contacts and controls. The eight-second history
// is independent of screen resolution and never retains canvas pixels.
const axes = [
  'x',
  'y',
  'z',
  'steer',
  'spin',
  'compression',
  'contactX',
  'contactY',
  'contactZ',
  'normalX',
  'normalY',
  'normalZ',
  'surfaceSoftness',
  'press',
  'shear',
  'bank',
  'residue',
  'fill',
  'sink',
  'ridge',
  'cut',
  'face',
  'brakeSlip',
  'forward',
]
const keys = ['throttle', 'brake', 'handbrake', 'steer']
const metrics = [
  'speed',
  'speedKph',
  'slipAngle',
  'verticalSpeed',
  'pitchAngle',
  'rollAngle',
  'landingImpact',
  'wheelsOnGround',
]
const clamp = (x, a, b) => Math.max(a, Math.min(x, b))
const slots = 256
export function pose() {
  return {
    position: new Vector3(),
    rotation: new Quaternion(),
    time: 0,
    psi: 22,
    lean: 0,
    cup: null,
    sprint: null,
    telemetry: {},
    control: {},
    wheels: [{}, {}, {}, {}],
    points: 0,
    multiplier: 1,
  }
}
export function readPose(g, p) {
  p.psi = g.psi ?? 22
  p.bedTime = g.terrain.surface?.time ?? 0
  p.position.copy(g.renderPos)
  p.rotation.copy(g.renderQuat)
  p.lean = g.view.root.children[0].rotation.z
  const t = g.vehicle.telemetry,
    ctr = g.input.vehicle
  for (const key of metrics) p.telemetry[key] = t[key] || 0
  for (const key of keys) p.control[key] = ctr[key] || 0
  for (let i = 0; i < 4; i++) {
    const a = g.vehicle.wheels[i],
      b = g.visualContacts[i],
      w = p.wheels[i]
    for (let j = 0; j < axes.length; j++) {
      const key = axes[j]
      if (key === 'residue') w.residue = g.sandFilm?.getComponent(i) || 0
      else if (j >= 13)
        w[key] = g.vehicle.soil?.wheels[i]?.[key] ?? (key === 'press' ? 1 : 0)
      else w[key] = (j < 6 ? a[key] : b[key]) || 0
    }
    w.contact = !!b.contact
  }
  p.telemetry.airborne = !!t.airborne
  p.points = g.skillLine?.points || 0
  p.multiplier = g.skillLine?.multiplier || 1
  const r = g.karak?.run,
    s = g.sprint?.run
  if (r) {
    const cup = (p.cup ??= {})
    cup.surge = r.surge || 0
    cup.crest = r.crest || 0
    cup.splashSide = r.splashSide || 0
    cup.tea = r.tea
    cup.tilt = r.tilt
    cup.wave = r.wave
    cup.splash = r.splash
    cup.time = r.time
    cup.left = r.left
    cup.score = r.score
    cup.percent = r.percent
    cup.reduced = g.chase.reducedMotion
  } else p.cup = null
  const side = g.challenge?.run
  if (s || g.lap || g.expedition || side) {
    const sprint = (p.sprint ??= {})
    const event = s ?? g.lap ?? g.expedition?.run ?? side
    const lapFinished = !!g.lap && g.finish?.element?.hidden === false
    const rush = side?.kind === 'bash'
    sprint.total =
      g.lap?.course?.gates ??
      event.course?.gates?.length ??
      side?.spots?.length ??
      0
    sprint.index = lapFinished ? sprint.total : (event.index ?? event.gate ?? 0)
    sprint.points = rush ? side.result : null
    sprint.found = side?.found ?? null
    sprint.time = s
      ? s.clock
      : g.lap
        ? lapFinished
          ? g.lap.last
          : g.lap.elapsed
        : rush
          ? side.left
          : event.result
  } else p.sprint = null
  return p
}
function interpolate(out, a, b, t) {
  const mix = (p, q) => p + (q - p) * t
  out.psi = mix(a.psi, b.psi)
  out.bedTime = mix(a.bedTime, b.bedTime)
  out.position.lerpVectors(a.position, b.position, t)
  out.rotation.slerpQuaternions(a.rotation, b.rotation, t)
  out.lean = mix(a.lean, b.lean)
  const base = t > 0.5 ? b : a
  if (a.cup && b.cup) {
    const cup = (out.cup ??= {})
    cup.time = mix(a.cup.time, b.cup.time)
    cup.tilt = mix(a.cup.tilt, b.cup.tilt)
    cup.wave = mix(a.cup.wave, b.cup.wave)
    cup.splash = mix(a.cup.splash, b.cup.splash)
    cup.surge = mix(a.cup.surge, b.cup.surge)
    cup.crest = mix(a.cup.crest, b.cup.crest)
    cup.splashSide = base.cup.splashSide
    cup.tea = base.cup.tea
    cup.score = base.cup.score
    cup.percent = base.cup.percent
    cup.reduced = base.cup.reduced
  } else out.cup = null
  if (a.sprint && b.sprint) {
    const sprint = (out.sprint ??= {})
    sprint.time = mix(a.sprint.time, b.sprint.time)
    sprint.index = base.sprint.index
    sprint.total = base.sprint.total
    sprint.points = base.sprint.points
    sprint.found = base.sprint.found
  } else out.sprint = null
  out.points = base.points
  out.multiplier = base.multiplier
  for (const key of metrics)
    out.telemetry[key] = mix(a.telemetry[key], b.telemetry[key])
  out.telemetry.airborne = base.telemetry.airborne
  out.telemetry.wheelsOnGround = base.telemetry.wheelsOnGround
  for (const key of keys) out.control[key] = mix(a.control[key], b.control[key])
  for (let i = 0; i < 4; i++) {
    const A = a.wheels[i],
      B = b.wheels[i],
      v = out.wheels[i]
    v.contact = base.wheels[i].contact
    for (let j = 0; j < axes.length; j++) {
      const key = axes[j]
      v[key] =
        j >= 6 && !(A.contact && B.contact)
          ? base.wheels[i][key]
          : mix(A[key], B[key])
    }
  }
  return out
}
// Store a take as a small, bounded sequence of transforms, never pixels.
// Copy a few samples per update while the original frame still exists.
export function deliveryStory(history) {
  const pool = []
  let peak = 0,
    at = 0,
    next = 0,
    end = 0,
    count = 0,
    saved = null,
    clock = -1
  function reset() {
    peak = count = at = next = end = 0
    clock = -1
  }
  function observe() {
    if (history.to < clock) reset()
    if (!history.count || history.to === clock) return
    clock = history.to
    const f = history.frame(history.count - 1),
      r = f.cup
    if (!r) return
    const weight =
      (r.splash || 0) * 0.9 +
      (r.crest || 0) * 0.33 +
      Math.abs(r.surge || 0) * 0.22 +
      (f.telemetry.speedKph || 0) / 285 +
      (f.telemetry.airborne ? 0.46 : 0)
    if (history.duration > 2 && weight > peak + 0.09) {
      peak = weight
      at = f.time
      count = 0
      next = Math.max(history.from, at - 3.95)
      end = at + 2
    }
    if (!peak || next < history.from - 0.01) return
    for (
      let i = 0;
      i < 6 && count < 91 && next <= Math.min(history.to, end);
      i++
    ) {
      const dest = (pool[count] ??= pose())
      history.sample(next, dest)
      next += 1 / 15
      count++
    }
  }
  function select() {
    if (
      saved ||
      count < 44 ||
      peak < 0.65 ||
      at >= history.from ||
      pool[count - 1].time < at
    )
      return
    // Playback must remain inside the active terrain, even after a long haul.
    const here = history.frame(history.count - 1).position
    for (let i = 0; i < count; i++)
      if (pool[i].position.distanceToSquared(here) > 225 * 225) return
    saved = {
      frames: history.frames,
      count: history.count,
      start: history.start,
    }
    Object.assign(history, { frames: pool, start: 0, count })
  }
  function restore() {
    if (saved) Object.assign(history, saved)
    saved = null
  }
  return { reset, observe, select, restore }
}

export class History {
  frames = Array.from({ length: slots }, pose)
  constructor() {
    this.clear()
  }
  clear() {
    this.start = 0
    this.count = 0
    this.clock = 0
    this.next = 0
    this.view = null
    this.region = ''
  }
  frame(i) {
    return this.frames[(this.start + clamp(i, 0, this.count - 1)) % slots]
  }
  get from() {
    return this.count ? this.frame(0).time : 0
  }
  get to() {
    return this.count ? this.frame(this.count - 1).time : 0
  }
  get duration() {
    return this.to - this.from
  }
  add(g, dt) {
    if (!(dt > 0)) return
    if (
      this.view !== g.view ||
      this.region !== g.settings.region ||
      (this.count &&
        this.frame(this.count - 1).position.distanceToSquared(g.renderPos) >
          Math.max(20, dt * 103) ** 2)
    ) {
      this.clear()
      this.view = g.view
      this.region = g.settings.region
    }
    this.clock += dt
    const status = g.karak?.run.status
    if (
      this.clock + 1e-6 < this.next &&
      status !== 'timeout' &&
      status !== 'empty' &&
      !g.sprint?.run?.done &&
      g.finish?.element?.hidden !== false
    )
      return
    this.next = Math.max(this.clock, this.next) + 1 / 30
    if (this.count === slots) {
      this.start = (this.start + 1) % slots
      this.count--
    }
    const entry = readPose(g, this.frame(this.count++))
    entry.time = this.clock
    // Constrain playback to terrain already in memory. No missing chunks,
    // extra Rapier bodies or forced teleports for a long high-speed run.
    while (this.count > 1) {
      const first = this.frame(0)
      if (
        this.clock - first.time <= 8.001 &&
        first.position.distanceToSquared(entry.position) < 275 * 275
      )
        break
      this.start = (this.start + 1) % slots
      this.count--
    }
  }
  index(t) {
    let i = 0,
      j = this.count
    while (i + 1 < j) {
      const k = (i + j) >> 1
      if (this.frame(k).time <= t) i = k
      else j = k
    }
    return i
  }
  sample(t, out) {
    if (!this.count) return null
    t = clamp(t, this.from, this.to)
    const i = this.index(t),
      a = this.frame(i),
      b = this.frame(i + 1)
    out.time = t
    return interpolate(
      out,
      a,
      b,
      b.time > a.time ? (t - a.time) / (b.time - a.time) : 0,
    )
  }
}
