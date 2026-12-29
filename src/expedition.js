// Continuous event profiles in a common survey grid. Physics, visible terrain,
// tyres and markers must use the same coordinates, including past the finish.
export const events = [
  [
    'moreeb',
    'Moreeb Dune',
    'تل مرعب',
    615,
    22,
    7,
    29,
    'liwa',
    'Hold momentum up the 219 m climb.',
    'حافظ على سرعتك لتسلق ارتفاع ٢١٩ م.',
  ],
  [
    'quarter',
    'Empty Quarter',
    'الربع الخالي',
    1940,
    38,
    12,
    93,
    'liwa',
    'Coast downhill. Refuel every third gate.',
    'وفّر الوقود على المنحدرات. تزوّد عند البوابات البرتقالية.',
  ],
  [
    'festival',
    'Desert Festival',
    'مهرجان الصحراء',
    865,
    20,
    9,
    43,
    'lahbab',
    'Slide and jump for time bonuses.',
    'انزلق واقفز لتكسب وقتاً إضافياً.',
  ],
  [
    'canyon',
    'The Canyon',
    'الوادي',
    1280,
    14,
    13,
    76,
    'fossilrock',
    'Stay in the wash and bank through the bends.',
    'التزم بمجرى الوادي واستفد من ميل المنعطفات.',
  ],
  [
    'storm',
    'Storm Chaser',
    'مطارد العاصفة',
    1530,
    25,
    11,
    64,
    'badayer',
    'Keep the dust front behind you.',
    'ابقَ أمام جدار الغبار.',
  ],
].map(([id, en, ar, length, width, n, gold, region, tip, hint]) => ({
  id,
  en,
  ar,
  length,
  width,
  n,
  gold,
  region,
  tip,
  hint,
}))
const { sin, cos, abs, min, max, atan } = Math
const cap = (v, l = 0, h = 1) => max(l, min(h, v))
const smooth = (t) => {
  t = cap(t)
  return t * t * (3 - 2 * t)
}
const mound = (s, x, r) =>
  abs(s - x) < r ? 0.5 + 0.5 * cos((Math.PI * (s - x)) / r) : 0
// Integral of a smooth, flat-topped ramp. Constant grade except at the toes.
function ramp(s, w) {
  if (s <= 0) return 0
  if (s >= w) return s - w / 2
  const k = s / w
  return s * k * k * (1 - 0.5 * k)
}
export function expeditionCourse(id, pro = false) {
  const def = events.find((e) => e.id === id)
  if (!def) return null
  const { length: L, width: W, n } = def,
    hill = id === 'moreeb',
    wash = id === 'canyon',
    gala = id === 'festival',
    wild = id === 'quarter'
  const yaw = wild ? Math.PI / 4 : 0,
    f = sin(yaw),
    c = cos(yaw)
  const amp =
    (pro ? -1 : 1) * (hill ? 4 : wild ? 43 : wash ? 30 : gala ? 24 : 32)
  const period = hill ? 73 : wild ? 132 : wash ? 56 : gala ? 54 : 89
  const spine = (s) =>
    amp *
    (sin(s / period) - 0.35 * sin(s / (period * 0.61))) *
    smooth((s - 45) / 110)
  const forward = (x, z) => x * f + z * c + L / 2
  const side = (x, z) => x * c - z * f - spine(forward(x, z))
  const point = (s, d = 0) => {
    const u = s - L / 2,
      b = spine(s),
      angle = yaw + atan(spine(s + 0.5) - spine(s - 0.5))
    return {
      x: b * c + u * f + d * cos(angle),
      z: u * c - b * f - d * sin(angle),
      yaw: angle,
    }
  }
  function bed(s, d) {
    const a = abs(d),
      shoulder = smooth((a - W * 0.56) / (W * 0.62)),
      rim = smooth((a - W * 0.8) / 43)
    const ripple =
      0.112 * sin(s * 0.155 + d * 0.031) * sin(s * 0.245 - d * 0.059)
    const crest =
      4.6 * sin(s * 0.049 + d * 0.023) + 3.2 * cos(s * 0.021 - d * 0.06)
    if (hill) {
      const face = (ramp(s - 107, 134) - ramp(s - 545, 69)) * (219 / 405.5)
      return (
        34 +
        face +
        1.1 * sin(s * 0.036) * smooth(s / 120) +
        ripple +
        shoulder * (3 + 1.7 * sin(0.06 * s)) +
        rim * (crest + 2.7) -
        min(168, 0.59 * ramp(a - 45, 58)) * smooth((s - 90) / 444)
      )
    }
    const r = smooth((s - 3) / 50)
    const bank = cap(d, -W, W) * sin(s / period) * r
    if (wash)
      return (
        43 +
        8 * cos(0.014 * s) +
        5 * sin(0.037 * s) +
        ripple +
        bank * 0.325 +
        shoulder * 3.3 +
        rim * (32 + crest * 1.5 + sin(0.086 * s) * 5)
      )
    if (gala)
      return (
        57 +
        3.5 * cos(s * 0.039) +
        bank * 0.25 +
        ripple +
        shoulder * 4.5 +
        rim * (7 + crest) +
        6 * mound(s, 135, 33) +
        7 * mound(s, 380, 40) +
        6 * mound(s, 695, 35)
      )
    if (wild)
      return (
        80 +
        22 * cos(s * 0.012) +
        r * (6 * sin(s * 0.042 + d * 0.007) + 4 * sin(s * 0.054 - d * 0.011)) +
        ripple +
        shoulder * (4.7 + crest * 0.4) +
        rim * (17 + 17 * cos(s * 0.022 + d * 0.05) + crest)
      )
    return (
      61 +
      10 * sin(0.018 * s) +
      4 * cos(0.049 * s) +
      ripple +
      bank * 0.123 +
      shoulder * 3.5 +
      rim * (11 + crest * 1.6) +
      6 * mound(s, 278, 36) +
      6 * mound(s, 943, 51) +
      5 * mound(s, 1308, 30)
    )
  }
  const height = (x, z, base) => {
    const s = forward(x, z),
      d = x * c - z * f - spine(s),
      edge = max(abs(d) - W - 85, -s - 55, s - L - 47)
    const feather = hill ? 385 : 147
    if (edge >= feather) return base(x, z)
    const h = bed(s, d)
    return edge <= 0 ? h : h + (base(x, z) - h) * smooth(edge / feather)
  }
  function surface(x, z) {
    const s = forward(x, z),
      d = x * c - z * f - spine(s),
      edge = smooth((abs(d) - W * 0.43) / (W * 0.6))
    const fines =
      0.5 + 0.5 * sin(0.064 * s - 0.11 * d) * sin(0.043 * s + 0.18 * d)
    return {
      softness: cap(
        (wild ? 0.37 : wash ? 0.2 : hill ? 0.26 : 0.295) +
          0.165 * fines +
          edge * 0.34,
      ),
      iron:
        (wash ? 0.42 : hill ? 0.59 : wild ? 0.38 : 0.71) +
        0.095 * sin(0.016 * s + d * 0.03),
      greatDune: hill ? 0.92 : 0.4,
      sabkha: wash ? 0.1 : 0.022,
      exposure: 0.7,
      track: d,
      arc: s,
    }
  }
  function colour(col, d, s) {
    const a = abs(d),
      worn = 1 - smooth((a - W * 0.25) / (W * 0.42))
    return col.multiplyScalar(
      1 -
        worn * (0.068 + 0.015 * sin(d * 2.5 + s * 0.025)) +
        0.047 * sin(s * 0.05 - d * 0.085),
    )
  }
  const gates = Array.from({ length: n }, (_, i) => {
    const s = (L * (i + 1)) / n,
      p = point(s),
      r = W * (pro ? 0.64 : 1) * (wild ? 0.82 : wash ? 0.81 : 0.72)
    return { ...p, s, r, dx: sin(p.yaw), dz: cos(p.yaw) }
  })
  return {
    ...def,
    pro,
    gold: pro ? Math.round(0.89 * def.gold) : def.gold,
    height,
    side,
    forward,
    point,
    surface,
    colour,
    start: point(0),
    gates,
  }
}
export class ExpeditionRun {
  constructor(course) {
    this.course = course
    this.reset()
  }
  reset() {
    this.elapsed =
      this.s =
      this.index =
      this.penalty =
      this.bonus =
      this.off =
      this.stuck =
      this.nudge =
        0
    this.fuel = 100
    this.wall = -120
    this.splits = []
    this.started = this.done = false
    this.fail = ''
    this.notice = ''
  }
  get target() {
    return this.course.gates[this.index]
  }
  get result() {
    return Math.max(0.01, this.elapsed + this.penalty - this.bonus)
  }
  get medal() {
    const t = this.result / this.course.gold
    return this.done && !this.fail ? (t <= 1 ? 3 : t <= 1.26 ? 2 : 1) : 0
  }
  rescue() {
    if (this.done) return
    const p = this.course.gates[this.index - 1]
    this.s = p ? Math.max(0, p.s - 3) : 0
    this.off = this.stuck = 0
    if (this.started) {
      this.penalty += 3
      this.notice = 'reset'
      this.nudge = 1.75
    }
    return this.course.point(this.s)
  }
  update(x, z, t, input, dt) {
    if (this.done || dt <= 0) return
    const course = this.course
    const s = course.forward(x, z),
      d = course.side(x, z)
    if (!this.started) {
      if (input.throttle < 0.04 && input.brake < 0.1 && s < 3) return
      this.started = true
    }
    const ds = s - this.s
    this.elapsed += dt
    this.nudge = Math.max(0, this.nudge - dt)
    const gate = this.target
    this.s = s
    if (course.id === 'storm') {
      this.wall = -120 + this.elapsed * 17 + Math.max(0, this.elapsed - 15) * 6
      if (s < this.wall) {
        this.fail = 'storm'
        this.done = true
        return
      }
    }
    if (course.id === 'quarter') {
      this.fuel = Math.max(
        0,
        this.fuel -
          dt *
            (0.34 +
              3.03 * input.throttle * input.throttle +
              0.38 * input.handbrake),
      )
      if (!this.fuel) {
        this.fail = 'fuel'
        this.done = true
        return
      }
    }
    if (course.id === 'festival' && ds > 0.02) {
      if (t.airborne && t.airtime > 0.18) this.bonus += dt * 0.84
      else if (Math.abs(t.slipAngle) > 0.22 && t.speed > 12)
        this.bonus += dt * 0.62
      this.bonus = Math.min(10, this.bonus)
    }
    // Use the gate plane rather than crossing an arbitrary z coordinate
    // in a bend. A car passing outside the flags must try the gate again.
    const ahead = (x - gate.x) * gate.dx + (z - gate.z) * gate.dz
    const line = Math.abs((x - gate.x) * gate.dz - (z - gate.z) * gate.dx)
    const inRange = Math.abs(s - gate.s) < gate.r + 10
    if (inRange && ahead >= 0 && ahead < 7 && line <= gate.r) {
      this.index++
      this.splits.push(this.result)
      this.notice = 'gate'
      this.nudge = 1.25
      if (course.id === 'quarter' && this.index % 3 === 0) {
        this.fuel = Math.min(100, this.fuel + 23)
        this.notice = 'fuel'
        this.nudge = 1.3
      }
      this.done = this.index === course.gates.length
      this.stuck = this.off = 0
      return
    }
    this.off = Math.abs(d) > course.width + 2 ? this.off + dt : 0
    this.stuck =
      t.speed < 0.85 && input.throttle > 0.55 && !input.handbrake
        ? this.stuck + dt
        : 0
    const last = course.gates[this.index - 1]?.s ?? 0
    if (
      this.off > 0.45 ||
      Math.abs(d) > course.width + 12 ||
      s > gate.s + 10 ||
      s < last - 28 ||
      this.stuck > 3.2
    )
      return this.rescue()
  }
}
