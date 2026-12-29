// Pick a natural slip face in the active desert. Place only at the
// start. Every subsequent position follows the unmodified vehicle.
;() => {
  const g = game,
    b = g.terrain.surface,
    f = b.avalanche
  let best = 0,
    x,
    z,
    yaw
  const h = (x, z) => g.groundAt(x, z)
  for (let i = -160; i <= 160; i += 6)
    for (let j = -150; j < 180; j += 6) {
      const a = g.curPos.x + i,
        c = g.curPos.z + j
      const ux = (h(a - 2, c) - h(a + 2, c)) * 0.25,
        uz = (h(a, c - 2) - h(a, c + 2)) * 0.25
      const grade = Math.hypot(ux, uz)
      if (grade < 0.49 || grade > 0.86) continue
      const across = Math.atan2(uz, -ux)
      const dx = Math.sin(across),
        dz = Math.cos(across)
      let value = 1
      for (let k = -9; k <= 18; k += 3) {
        const u = a + k * dx,
          v = c + k * dz
        const slope =
          (h(u + 2 * dz, v - 2 * dx) - h(u - 2 * dz, v + 2 * dx)) * 0.25
        value -=
          0.355 * Math.abs(slope - 0.71) + 0.036 * Math.abs(h(u, v) - h(a, c))
      }
      if (value > best) {
        best = value
        x = a - 7 * dx
        z = c - 7 * dz
        yaw = across
      }
    }
  if (!best) throw Error('No slip face')
  let max = 0,
    frames = 0,
    high = 0
  const move = (n, t = 0, s = 0, brake = 0, slide = 0) => {
    for (let i = 0; i < n; i++) {
      drive(1, t, s, brake, slide)
      max = Math.max(max, f.count)
      high = Math.max(high, Math.abs(g.vehicle.telemetry.rollAngle))
      if (f.count) frames++
    }
  }
  let started = false
  window.stage = (name) => {
    restoreCamera()
    if (!started) {
      light(0.234)
      g.placeOnCourse(x, z, yaw, 5)
      b.clear()
      move(14, 0.13)
      started = true
    }
    if (name === 'first') move(16, 0.47)
    if (name === 'run') move(21, 0.52)
    if (name === 'flick') move(14, 0.56, -0.37, 0, 0.39)
    if (name === 'rest') move(16, 0.17, 0.12, 0.74)
    if (name === 'tire') pose(-3.75, -0.05, -3.46, -1.42, -0.77, -1.5, 46)
    if (name === 'heel') pose(-0.62, 0.87, -5.62, -1.38, -0.66, -1.61, 46)
    if (name === 'look') pose(4.54, 3.16, -5.47, -1.41, -0.62, -2.15, 57)
    if (name === 'edge') pose(-4.36, 1.14, -4.63, -0.95, -0.79, -1.58, 54)
    if (name === 'toe') pose(-2.43, -0.24, -3.76, -1.42, -0.77, -1.5, 44)
    if (name === 'shoulder') pose(0, 4.6, -3.65, -0.36, -0.88, -2.53, 58)
    if (name === 'stop') move(23, 0, 0, 0.44)
    const mass = f.totals
    if (name === 'clear') {
      b.clear()
      if (f.count || f.totals.launched) throw Error('Reset left a flow')
      if (!frames) throw Error('No avalanche at ' + JSON.stringify([x, z, yaw]))
    }
    if (
      Math.abs(mass.moving + mass.dropped + mass.retired - mass.released) >
      0.0001
    )
      throw Error('Unbalanced flow')
    return [
      x,
      z,
      yaw,
      mass.launched,
      f.count,
      max,
      frames,
      mass.dropped * 62.5,
      high * 57.296,
    ].map((v) => +v.toFixed(3))
  }
}
