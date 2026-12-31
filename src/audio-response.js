// Combustion and driveline control signals. Normalized from the same gear,
// throttle and axle loads as the HUD, without altering vehicle simulation.
const sat = (x) => Math.min(1, Math.max(0, x))
const ease = (x, target, dt, seconds) =>
  x + (target - x) * -Math.expm1(-dt / seconds)

// Base loops are centred on an 87 Hz firing order. The two sources for
// twins use their own rev range. Never multiply the player's difficulty
// or tyre pressure into pitch. Wheel slip and load do that mechanically.
const profiles = {
  wagon: {
    loop: 0,
    pitch: 1,
    ratio: 1,
    dry: 0.71,
    load: 0.61,
    turbo: 0.38,
    cabin: 1,
    mass: 1,
    bark: 0.45,
  },
  pickup: {
    loop: 1,
    pitch: 0.78,
    ratio: 1,
    dry: 0.64,
    load: 0.68,
    turbo: 0.31,
    cabin: 0.83,
    mass: 1.19,
    bark: 0.62,
  },
  suhail: {
    loop: 2,
    pitch: 1.04,
    ratio: 174 / 134,
    dry: 0.67,
    load: 0.43,
    turbo: 1,
    cabin: 0.97,
    mass: 1.03,
    bark: 0.93,
  },
  buggy: {
    loop: 3,
    pitch: 0.92,
    ratio: 87 / 82,
    dry: 0.85,
    load: 0.34,
    turbo: 0.65,
    cabin: 0.23,
    mass: 0.79,
    bark: 0.77,
  },
  moto: {
    loop: 2,
    pitch: 1.16,
    ratio: 1.61,
    dry: 0.91,
    load: 0.175,
    turbo: 0,
    cabin: 0,
    mass: 0.52,
    bark: 0.61,
  },
}

export function driveline() {
  return {
    id: null,
    gas: 0,
    compression: 0,
    twist: 0,
    shifter: 0,
    gear: 0,
    preload: 0,
    boost: 0,
    open: 0,
    rev: 0,
    shift: 0,
    thump: 0,
    tick: 0,
    vent: 0,
    pop: 0,
    hand: false,
    parking: false,
    flex: 0,
    roll: 0,
    clunk: 0,
    impulses: 0,
    cabin: 0,
    gust: 0,
    wind: 0,
    rub: 0,
    side: 0,
    grit: 0,
    revGain: 0,
    loopRate: 1,
    turboRate: 1,
    turboGain: 0,
    dry: 1,
  }
}

export function response(s, g, seconds, landing, side) {
  const car = g.vehicle,
    t = car.telemetry,
    d = car.soil
  const name = g.audio.body || g.settings?.vehicle?.body
  const p = profiles[name] || profiles.wagon
  const gear = g.audio.gear || 1
  const dt = Math.max(0.001, Math.min(0.1, seconds))
  const fresh = p !== s.id || seconds > 0.25
  const throttle = sat(g.input?.vehicle?.throttle || 0)
  const hand = (g.input?.vehicle?.handbrake || 0) > 0.32
  const v = sat(t.speedKph / 126)
  const ground = t.wheelsOnGround * 0.25
  const rev = sat(g.audio.rev || 0)
  const upgrade = sat((car.boostLevel || 0) * 0.5)
  const cabin = g.onboard ? p.cabin : 0

  let spin = 0,
    stroke = 0,
    twist = 0
  for (let i = 0; i < 4; i++) {
    const w = d?.wheels?.[i]
    const y = car.wheels?.[i]?.compression || 0
    spin += 0.25 * (w?.spinSlip || 0)
    stroke += 0.25 * y
    twist += (i === 0 || i === 3 ? 0.5 : -0.5) * y
  }
  if (fresh) {
    s.id = p
    s.gear = gear
    s.gas = throttle
    s.compression = stroke
    s.twist = twist
    s.hand = hand
    s.cabin = cabin
    s.roll = t.rollAngle || 0
    s.shifter = s.boost = s.tick = s.preload = s.impulses = s.flex = s.clunk = 0
  }
  s.impulses = Math.max(0, s.impulses - dt)
  s.clunk = Math.max(0, s.clunk - dt)
  s.shifter = Math.max(0, s.shifter - dt)
  s.tick = Math.max(0, s.tick - dt)
  s.shift = s.pop = s.vent = s.thump = 0
  s.parking = false

  // Suppress chatter when the simulation hovers either side of a ratio.
  if (
    gear !== s.gear &&
    gear > 0 &&
    s.gear > 0 &&
    t.speedKph > 17 &&
    !s.shifter &&
    ground
  ) {
    s.shift = gear > s.gear ? 1 : -1
    s.shifter = 0.26
  }
  if (hand && !s.hand && !s.tick && t.speedKph > 5) {
    s.parking = true
    s.tick = 0.31
  }
  const lifting = s.gas > 0.39 && throttle < 0.24
  if (!fresh && !s.impulses && (lifting || s.shift > 0) && s.preload > 0.14) {
    const lift = lifting ? 1 : 0.54
    s.vent = s.boost * lift
    s.pop = sat((s.preload - 0.11) * 1.32) * lift * (p.bark + 0.19 * upgrade)
    s.preload = 0
    s.impulses = 0.34
  }
  const shiftDip = sat((s.shifter - 0.121) * 7.6)
  const desired =
    throttle * sat((rev - 0.22) * 1.44) * (p.turbo + 0.47 * upgrade)
  s.boost = ease(
    s.boost,
    Math.min(desired, 1.2) * (1 - shiftDip),
    dt,
    desired > s.boost ? 0.32 : 0.083,
  )
  s.gas = ease(s.gas, throttle, dt, 0.063)
  s.preload = ease(s.preload, s.gas * sat((rev - 0.29) * 1.54), dt, 0.16)
  s.rev = sat(rev + 0.16 * spin + 0.062 * (d?.churn || 0))
  // A loaded climb opens the intake. On the descent unload the motor
  // smoothly, keeping the fundamental frequency tied to measured revs.
  const grade = Math.sin(t.pitchAngle || 0) * ground * sat(v * 5)
  s.hill = ease(
    fresh ? 0 : s.hill || 0,
    Math.max(-1, Math.min(1, grade * 2.5)),
    dt,
    0.23,
  )
  s.open =
    s.gas * (t.airborne ? 0.47 : 1 + 0.22 * s.hill) * (1 - 0.58 * shiftDip)
  s.dry = p.dry * (1 - 0.24 * shiftDip) * (1 - 0.16 * cabin)
  s.loopRate = (0.52 + 0.65 * s.rev) * p.pitch * p.ratio
  s.revGain =
    p.load *
    (0.11 + 0.23 * s.rev + 0.67 * s.open + 0.09 * spin) *
    (1 - 0.27 * cabin)
  s.turboRate = 0.62 + 0.68 * s.boost + 0.22 * s.rev
  s.turboGain = (0.028 + 0.047 * upgrade) * s.boost * (1 - 0.42 * cabin)
  s.cabin = ease(s.cabin, cabin, dt, 0.077)

  // Axle articulation and chassis roll strain the mounts. Velocity gating
  // keeps a parked vehicle silent, even if the suspension settles on a bank.
  const roll = t.rollAngle || 0
  const movement = Math.abs(twist - s.twist) + Math.abs(roll - s.roll) * 0.38
  const stress = sat((movement / dt - 0.24) * 0.45) * ground * sat(v * 5)
  s.flex = ease(s.flex, stress, dt, 0.105)
  const rise = (stroke - s.compression) / dt
  const bottom = sat((stroke - 0.47) * 3) * sat((rise - 0.63) * 0.24)
  const contact = g.sceneryResponse?.stats
  const hit = Math.max(bottom * 0.79, landing, contact?.knock || 0)
  if (
    !fresh &&
    !s.clunk &&
    hit > 0.23 &&
    ground > 0.24 &&
    (v > 0.045 || contact?.knock > 0.5)
  ) {
    s.thump = sat(hit) * p.mass
    s.clunk = 0.34
  }
  s.grit =
    ground *
    sat(v * 2) *
    sat(
      (contact?.rustle || 0) +
        0.36 * t.surfaceSoftness +
        0.57 * (d?.bank || 0) +
        0.63 * (d?.discharge || 0) +
        0.56 * spin +
        0.52 * (d?.churn || 0),
    )
  s.rub = sat(d?.belly || 0) * sat(v * 4.5) * ground
  s.side = side
  const wind = g.terrain?.sand?.uWind?.value
  const right = g.chase?.camera?.matrixWorld?.elements
  const cross = wind && right ? wind.x * right[0] + wind.y * right[8] : 0
  const storm = sat(g.terrain?.sand?.uStormLift?.value || 0)
  s.wind = Math.max(
    -0.91,
    Math.min(0.91, -cross * (0.28 + 0.35 * storm) + side * 0.73 * v),
  )
  s.gust = storm * 0.069
  s.gear = gear
  s.hand = hand
  s.compression = stroke
  s.twist = twist
  s.roll = roll
  return s
}
