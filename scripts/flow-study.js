// Repeat an identical drive with and without the shutter.
// Reduced motion is toggled only after simulation and camera movement.
;() => {
  const g = game
  window.stage = (name) => {
    const [key, still] = name.split('-')
    if (!still) {
      g.chase.reducedMotion = false
      if (key === 'launch') {
        light(0.799)
        drive(44)
        drive(29, 1)
      }
      if (key === 'pace') drive(43, 1)
      if (key === 'bend') drive(13, 1, 0.51, 0, 0.52)
      if (key === 'lock') drive(9, 0.96, 0.46, 0, 0.59)
      if (key === 'cross') pose(5.2, 1.6, 0.05, 0, -0.29, 0.17, 62)
      if (key === 'gather') {
        restoreCamera()
        drive(11, 0.82, -0.41)
      }
      if (key === 'exit') drive(29, 1, -0.1)
      if (key === 'down') drive(52, 1)
      if (key === 'fast') drive(48, 1)
    }
    g.chase.reducedMotion = !!still
    const t = g.vehicle.telemetry
    return [t.speedKph, t.slipAngle, t.wheelsOnGround]
  }
}
