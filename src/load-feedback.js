// Follow the reaction at the wheel, separately from the driver's steering
// command. A critically damped mount loads into the turn, then releases as
// the tyre climbs out of its furrow. Closed-form integration avoids a
// stiffer camera at low render rates.
const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x))
function damper(rate) {
  let value = 0,
    rateOfChange = 0
  return (target, dt) => {
    if (dt === 0) {
      value = target
      rateOfChange = 0
      return value
    }
    const offset = value - target
    const k = rateOfChange + rate * offset
    const e = Math.exp(-rate * dt)
    rateOfChange = (rateOfChange - rate * k * dt) * e
    value = target + e * (offset + k * dt)
    return value
  }
}
export function loadMount() {
  const press = damper(16),
    arm = damper(11),
    carry = damper(7)
  const pose = { push: 0, sway: 0, drop: 0, roll: 0, recoil: 0 }
  return (dt, soil, reset = false) => {
    if (!soil || reset || dt <= 0) {
      press(0, 0)
      arm(0, 0)
      carry(0, 0)
      pose.push = pose.sway = pose.drop = pose.roll = pose.recoil = 0
      return pose
    }
    const wall = clamp((soil.resistance || 0) * 0.46)
    const bite = clamp(
      clamp(soil.drag * 0.36 + wall * 0.14) * clamp(soil.bank * 1.75) +
        0.54 * (soil.belly || 0) +
        0.26 * (soil.loosePocket || 0) +
        0.41 * (soil.compression || 0),
    )
    const weight = press(bite, dt)
    const tail = carry(bite, dt)
    const side = arm(
      clamp(soil.lateral * 0.37, -1, 1) * clamp(soil.bank * 2.1),
      dt,
    )
    const onset = weight - tail
    pose.recoil = onset
    pose.push = 0.24 * weight + 0.41 * onset
    pose.sway = -0.16 * side
    pose.drop = 0.075 * weight + 0.14 * onset
    pose.roll = -0.015 * side
    return pose
  }
}

// A single entry pulse on phones. On dual-rumble pads, a short low-frequency
// effect follows sustained drag until the tyres climb out. Never replace
// a pending impact, UI event or rollover, or vibrate in a hidden window.
export function sustainGrip(
  device,
  t,
  enabled,
  bite,
  priority,
  now = performance.now(),
) {
  if (
    !enabled ||
    !device.on ||
    !device.sliding ||
    bite < 0.16 ||
    t.airborne ||
    t.wheelsOnGround < 2 ||
    t.speed < 7 ||
    t.forwardSpeed < 5 ||
    now < device.busyUntil ||
    document.hidden
  )
    return
  const pad = device.actuator()
  if (!pad) return
  const load = clamp(bite)
  const duration = 125
  device.busyUntil = now + duration
  device.busyPriority = priority
  try {
    pad
      .playEffect('dual-rumble', {
        startDelay: 0,
        duration,
        weakMagnitude: 0.025 + 0.148 * load,
        strongMagnitude: 0.045 + 0.41 * load,
      })
      ?.catch?.(() => {})
  } catch {
    // A controller can disappear between sampling the axes and dispatch.
  }
}
