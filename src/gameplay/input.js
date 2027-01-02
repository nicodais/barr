const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(x, a))
const approach = (a, b, step) => a + clamp(b - a, -step, step)

// Keep the initial handbrake bite, then let the rear wheels roll as
// sideslip builds. Never soften a stationary park, reverse or panic stop.
export function slideControl(input, t, assist, body) {
  if (
    !assist ||
    input.handbrake <= 0 ||
    input.brake > 0.05 ||
    t.airborne ||
    t.forwardSpeed < 6 ||
    body === 'moto'
  )
    return
  const slip = clamp((Math.abs(t.slipAngle || 0) - 0.1) / 0.48)
  const moving = clamp((t.forwardSpeed - 6) / 6)
  const release = moving * slip * slip * (3 - 2 * slip)
  input.handbrake *= 1 - release * (body === 'buggy' ? 0.68 : 0.55)
}

// Keep keyboard and two-button controls progressive while leaving analog
// sources alone. Full-lock turns remain available at low speeds.
export class DigitalDrive {
  reset() {
    this.steer = this.gas = this.brake = this.hold = 0
  }
  constructor() {
    this.reset()
  }
  apply(input, dt, t, assist, pace, guide = 0) {
    const accel = clamp(input.throttle)
    const v = Math.max(0, t.forwardSpeed)
    const direction = Math.sign(input.steer)
    const signChange = direction * this.steer < 0
    this.hold = !direction || signChange ? 0 : this.hold + dt
    const reduced = assist && !input.handbrake
    const speed = clamp((v - 4) / 18)
    const lock = reduced
      ? 0.62 -
        0.29 * speed +
        (0.38 - 0.18 * speed) * clamp((this.hold - 0.4) / 0.63)
      : 1
    const target = input.steer * lock
    // Release the steering lock faster when coming out of a powerslide.
    const catchSlide =
      assist && !input.handbrake && v > 6 && Math.abs(t.slipAngle || 0) > 0.24
    const centering = signChange || Math.abs(target) < Math.abs(this.steer)
    this.steer = approach(
      this.steer,
      target,
      dt * (centering ? (catchSlide ? 8.4 : 6.1) : reduced ? 1.76 : 3.3),
    )
    input.steer = clamp(
      this.steer + guide * (1 - clamp(Math.abs(this.steer) * 1.85)),
      -1,
      1,
    )
    // Proportional throttle, grade compensation and a soft downhill brake.
    // Coasting and reversing remain entirely under the driver's control.
    const brake = input.brake
    const speedError = pace / 3.6 - v
    const cruising = pace && accel > 0.035 && brake < 0.04
    const gas = cruising
      ? clamp(
          0.119 + speedError * 0.235 + Math.sin(t.pitchAngle) * 0.59,
          0,
          0.55,
        ) * accel
      : accel
    const stop =
      cruising && v > 4 ? clamp(-0.13 * speedError - 0.065, 0, 0.67) : brake
    this.brake = approach(this.brake, stop, dt * (cruising ? 1.7 : 5.4))
    this.gas = approach(
      this.gas,
      gas,
      dt * (gas > this.gas ? (cruising ? 1.55 : 3.75) : 5.5),
    )
    input.brake = this.brake
    input.throttle = this.brake > 0.04 ? 0 : this.gas
  }
}

// Bias the wheel toward the approach to the next bend. The player still
// chooses the line. Manual steering, braking to reverse or sliding takes priority.
export function guideSteering(
  t,
  assist,
  p,
  f,
  q,
  drop,
  course,
  route,
  trip,
  event,
) {
  if (drop && assist && !t.airborne && t.forwardSpeed > 3) {
    const x = drop.x - p.x,
      z = drop.z - p.z,
      d = Math.hypot(x, z)
    if (d > 15 && x * f.x + z * f.z > 0.56 * d)
      return clamp(((x * f.z - z * f.x) * 0.59) / d, -0.16, 0.16)
  }
  // A small correction when buttons are released in a sprint. The
  // driver still turns the vehicle and chooses the speed and drift line.
  if (
    trip?.started &&
    !trip.done &&
    assist &&
    t.forwardSpeed > 3 &&
    !t.airborne
  ) {
    const next = trip.course.point(
      trip.s + clamp(t.forwardSpeed * 0.73 + 7, 12, 34),
    )
    const x = next.x - p.x,
      z = next.z - p.z,
      d = Math.hypot(x, z)
    if (d < 4 || x * f.x + z * f.z < d * 0.45) return 0
    return clamp(((x * f.z - z * f.x) / d) * 0.63, -0.185, 0.185)
  }
  if (
    event?.started &&
    !event.done &&
    !event.missed &&
    assist &&
    t.forwardSpeed > 3 &&
    !t.airborne
  ) {
    const target = event.target
    const x = target.x - p.x,
      z = target.z - p.z
    const d = Math.hypot(x, z)

    if (d < 12 || x * f.x + z * f.z < 0.53 * d) return 0
    return clamp(((x * f.z - z * f.x) / d) * 0.55, -0.127, 0.127)
  }
  if (!course || !assist || t.forwardSpeed < 2 || t.airborne) return 0
  const target = course.point(route.s + clamp(t.forwardSpeed * 0.85 + 3, 8, 16))
  const angle =
    Math.atan2(target.x - p.x, target.z - p.z) -
    Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.x * q.x + q.y * q.y))
  if (Math.cos(angle) < 0.33) return 0
  const factor = clamp((Math.abs(route.lateral) - 0.75) / 3.7)
  return clamp(Math.sin(angle) * (0.34 + factor * 0.72), -0.45, 0.45)
}
// Called by the existing fixed physics step for the button layout only.
// Distinguish an actual held pedal from a fading brake signal or Karak's
// automatic descent braking. Keep wheel forces and the reverse speed cap.
export function pedalGear(car, input, dt, forward, contacts) {
  if (
    !input.buttonBrake ||
    input.brake <= 0.05 ||
    input.throttle > 0.01 ||
    input.handbrake ||
    !contacts ||
    forward > 0.4
  ) {
    car.stoppedTimer = car.reverseRamp = 0
    return
  }
  car.stoppedTimer += dt
  if (car.stoppedTimer >= 0.18)
    car.reverseRamp = Math.min(1, car.reverseRamp + dt / 0.2)
}

// A thumb can stay on the accelerator, glide up to Slide and glide
// back down to drive out. A direct Slide press remains a handbrake.
// The powered gesture cannot accelerate a stationary or reversing car.
export function pedalTransition(previous, next) {
  if (next === 'drift' && (previous === 'go' || previous === 'carve'))
    return 'carve'
  return next
}
export function carvePedal(input, telemetry, assist) {
  if (input.brake || telemetry.forwardSpeed < 5) return
  input.throttle = 0.74
  input.handbrake = 0.58
  if (assist) input.steer *= 0.72
}

export function paceLimit(karak, delivery, wadi, fast) {
  return !karak || fast ? 0 : delivery ? 78 : wadi ? 34 : 52
}
