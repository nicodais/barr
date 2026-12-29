// Two real Gate Sprint starts. Capture at 24 fps via rally-study.py
// --mobile --sprint --medals --script scripts/grid-camera.js. Night
// starts part way down the straight. Only the camera is staged.
;() => {
  let frame = -1
  const g = game
  window.stage = async (name) => {
    restoreCamera()
    const [part, s] = name.split('-')
    const i = Number(s)
    const moon = part === 'night'
    if (frame >= i) throw Error('Frames must be in ascending order')
    if (frame < 0) {
      if (!g.sprint?.pack?.racing) throw Error('Select Race medal rivals')
      await g.sprint.pack.ready
      light(moon ? 0 : 0.16)
      drive(112)
      if (moon) {
        await g.starlight()
        drive(21, 0.96)
      }
    }
    while (frame < i) {
      frame++
      if (!moon || frame < 31) drive(1, 0.96, 0, 0, 0, 24)
      else if (frame < 51) drive(1, 0.98, 0.58, 0, 0.77, 24)
      else drive(1, 0.9, -0.21, 0, 0, 24)
    }
    const u = Math.min(1, i / 68)
    if (!moon) {
      const t = u * u * (3 - 2 * u)
      if (i < 40) {
        pose(
          -6.4 + 5.9 * t,
          4.1 - 1.22 * t,
          -12.4 + 3.64 * t,
          0.2,
          0.01,
          1.3,
          60 - 3 * t,
        )
      } else {
        const q = (i - 40) / 28
        pose(
          0.42 - q * 0.56,
          1.5 + 0.59 * q,
          -7.3 - 0.18 * q,
          0.02,
          0.46,
          1.39,
          57 + 3 * q,
        )
      }
    } else {
      if (i < 30) pose(0.28, 1.57 - 0.28 * u, -7.4, 0.03, 0.53, 1.85, 54)
      else {
        const a = (i - 30) / 38
        pose(
          -3.62 + 3.13 * a,
          0.57 + 0.03 * a,
          -4.91 - 1.5 * a,
          -0.17,
          -0.23,
          -1.02,
          51 - 4 * a,
        )
      }
    }
    g.sprint.pack.draw()
    const v = g.vehicle.telemetry
    return [
      g.sprint.run.index,
      v.speedKph,
      v.slipAngle,
      g.timeOfDay.state.night,
    ].map((n) => +n.toFixed(3))
  }
}
