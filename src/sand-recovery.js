// In open sand the stock manual reset uses the last upright position.
// While pinned to a boulder that position converges on the boulder itself.
// Keep a short distance-sampled exit route. Never move the car until the
// driver asks to be recovered. Course and timed-mode resets are independent.
export function sandRecovery(g) {
  const car = g.vehicle,
    chip = g.input.touch?.topLeft?.querySelector(
      '.touch-chip:not(.touch-chip-icon)',
    )
  const count = 40,
    xs = new Float64Array(count),
    zs = new Float64Array(count)
  let n = 0,
    start = 0,
    effort = 0,
    armed = false,
    correctedTip = null,
    hold = 0,
    x = 0,
    z = 0
  const active = () =>
    !g.expedition &&
    !g.challenge &&
    !g.lap &&
    !g.race &&
    !g.karak &&
    !g.sprint?.active &&
    !g.choosing &&
    !g.extreme?.destroyed
  // An impact can briefly trigger the first slide lesson. If it's still
  // visible once the driver is pinned, use that same slot for the action
  // they can take. Leave completed tutorials and other lessons alone.
  function arm() {
    armed = true
    chip?.classList.add('pull-free')
    const tip = g.firstRun
    if (
      !chip ||
      g.input.touch.element?.hidden ||
      tip?.showing?.id !== 'welcome'
    )
      return
    correctedTip = tip.showing
    tip.element.textContent =
      chip.ownerDocument?.documentElement.lang === 'ar'
        ? 'اضغط على «استعادة» للابتعاد عن العائق.'
        : 'Tap Reset to move clear of the obstacle.'
    tip.dwell = 6
  }
  function disarm() {
    if (armed) chip?.classList.remove('pull-free')
    if (correctedTip && g.firstRun?.showing === correctedTip)
      g.firstRun.dwell = 0
    correctedTip = null
    armed = false
    effort = 0
  }
  function clear() {
    hold = n = start = 0
    disarm()
  }
  // Walk backwards over actual contact positions to find a place to turn
  // around and drive out. Avoid nearby samples from a turn on the spot.
  function route(p) {
    let at = -1,
      exit = null
    for (let i = 0; i < n; i++) {
      const j = (start + count - 1 - i) % count
      const dx = xs[j] - p.x,
        dz = zs[j] - p.z
      if (dx * dx + dz * dz > 27 * 27) break
      if (at < 0) {
        if (dx * dx + dz * dz >= 8 * 8) at = j
        continue
      }
      const u = xs[j] - xs[at],
        v = zs[j] - zs[at]
      // A short approach can still have a car width of verified trail
      // beyond the retreat point. Prefer a longer baseline if available.
      const d2 = u * u + v * v
      if (d2 < 2.2 * 2.2 || u * dx + v * dz < 1) continue
      exit = { x: xs[at], z: zs[at], yaw: Math.atan2(u, v) }
      if (d2 >= 4 * 4) break
    }
    return exit
  }
  // Facing straight up a slipface can send the car rolling right back
  // into the obstacle before the driver has time to press Drive. Only
  // survey the slope on a requested reset. On a hard climb, take the
  // contour that leads farther from the obstruction.
  function exitYaw({ x, z, yaw }, p) {
    const gx = (g.groundAt(x + 1, z) - g.groundAt(x - 1, z)) / 2,
      gz = (g.groundAt(x, z + 1) - g.groundAt(x, z - 1)) / 2
    if (gx * Math.sin(yaw) + gz * Math.cos(yaw) <= 0.32) return yaw
    return (x - p.x) * gz - (z - p.z) * gx >= 0
      ? Math.atan2(gz, -gx)
      : Math.atan2(-gz, gx)
  }
  const recover = car.recover.bind(car),
    warp = car.warpTo.bind(car)
  car.recover = (reason = 'manual') => {
    if (armed && reason === 'manual' && active()) {
      const dst = route(g.curPos)
      if (dst) {
        car.lastUprightPos = {
          x: dst.x,
          z: dst.z,
          y: g.groundAt(dst.x, dst.z) + 1.6,
        }
        car.lastUprightYaw = exitYaw(dst, g.curPos)
      }
    }
    clear()
    return recover(reason)
  }
  car.warpTo = (...args) => {
    clear()
    return warp(...args)
  }
  return (dt, input) => {
    if (!active()) {
      if (n || effort || armed) clear()
      return
    }
    const p = g.curPos,
      t = car.telemetry
    const dx = p.x - x,
      dz = p.z - z
    if (n && dx * dx + dz * dz > 40 * 40) clear()
    const speed = t.speed
    const moving = speed > 2.4
    if (armed) {
      hold -= dt
      if (moving || hold <= 0) disarm()
    }
    // On steeper approaches require four planted tyres and low sideslip.
    // Skip impacts, landings and extreme cross-slopes.
    if (
      moving &&
      t.wheelsOnGround >= 3 &&
      (!n || dx * dx + dz * dz >= 1.44) &&
      Math.abs(t.slipAngle) < 0.39 &&
      Math.abs(t.rollAngle) < 0.55 &&
      (Math.abs(t.pitchAngle) < 0.426 ||
        (t.wheelsOnGround === 4 &&
          Math.abs(t.slipAngle) < 0.3 &&
          t.pitchAngle ** 2 + t.rollAngle ** 2 < 0.64 ** 2))
    ) {
      xs[start] = x = p.x
      zs[start] = z = p.z
      start = (start + 1) % count
      n = Math.min(n + 1, count)
    }
    if (
      n > 3 &&
      speed < 0.95 &&
      t.wheelsOnGround >= 1 &&
      !t.rolledOver &&
      ((input.throttle > 0.44 && input.brake < 0.1) ||
        (input.throttle < 0.01 &&
          input.brake > 0.44 &&
          car.reverseRamp >= 0.9)) &&
      input.handbrake < 0.12
    ) {
      if (!armed) {
        effort += dt
        if (effort >= 1.6) {
          effort = 0
          if (route(p)) arm()
        }
      }
      if (armed) hold = 7
    } else effort = Math.max(0, effort - dt * 3)
  }
}
