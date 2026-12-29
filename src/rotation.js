const clamp = (x) => Math.max(0, Math.min(1, x))

// Tread velocity in m/s. Rapier's unpowered rolling estimate divides
// chassis speed by the *shortened* terrain ray, so it over-rotates on soft
// sand and never locks a skidding wheel. The tread retains its own radius.
// The suspension still uses Rapier and the loaded, yielding contact depth.
export function driveWheel(w, dt, ground, force, brake, hand, weight, radius) {
  const u = w.forward,
    speed = Math.abs(u)
  const lock = clamp((hand - 0.045) / 0.77)
  const brakeSlip = clamp(brake / (weight * 0.78))
  if (!ground) {
    // A spinning wheel freewheels over a crest. A rear brake can stop it
    // in the air, but airborne tread never makes a groove or a dust plume.
    const motor = clamp(Math.abs(force) / weight) * Math.sign(force)
    const spin = w.treadSpeed + dt * motor * 9
    w.treadSpeed = spin * Math.exp(-dt * (0.36 + 4 * brakeSlip + 27 * lock))
    w.rotation += (w.treadSpeed * dt) / radius
    w.spinSlip = w.brakeSlip = w.churn = 0
    w.rolling = false
    return force
  }
  const softness = w.loose
  const driven = Math.abs(force) / weight
  const effort =
    clamp(driven / (0.34 + 0.72 * Math.min(1.6, w.load))) * (1 - 0.75 * lock)
  const lug = clamp(softness * (0.75 + 0.38 * effort + 0.17 * w.bank))
  const launch = 1 - clamp(speed / 9)
  const driveSpeed =
    effort *
    (0.04 +
      lug *
        (1.46 +
          launch * 3.68 +
          speed * (0.082 + 0.122 * w.bank) +
          Math.min(0.91, Math.abs(w.side) * 0.112)))
  // Service braking retains some rolling grip, a held handbrake progressively
  // locks the rear pair only. The front tyres can still be steered out.
  const braking = Math.max(lock, brakeSlip * (0.061 + 0.31 * softness))
  const demanded = (u + Math.sign(force) * driveSpeed) * (1 - braking)
  if (!w.rolling && Math.abs(w.treadSpeed) < 0.01 && !lock) w.treadSpeed = u
  const rate = lock > 0.3 ? 32 : effort > 0.7 ? 14 : 22
  w.treadSpeed += (demanded - w.treadSpeed) * (1 - Math.exp(-dt * rate))
  if (lock === 1 && Math.abs(w.treadSpeed) < 0.05) w.treadSpeed = 0
  w.rolling = true
  w.rotation += (w.treadSpeed * dt) / radius
  const delta = Math.abs(w.treadSpeed) - speed
  w.spinSlip = clamp(delta / (3.49 + 0.2 * speed)) * clamp(driven * 3)
  w.brakeSlip = clamp(-delta / Math.max(speed, 1.25)) * clamp(braking * 4)
  w.churn = clamp(Math.max(w.spinSlip, w.brakeSlip) * softness)
  // The extra axle torque available on a loose, loaded sidewall is spent
  // throwing sand rather than accelerating the chassis. Taper this on a
  // straight run, keeping enough drive for a hill start and countersteer.
  return force * (1 - w.spinSlip * softness * (0.035 + 0.095 * w.bank))
}
