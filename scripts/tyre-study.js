;() => {
  const g = game
  const inspect = () => {
    const view = g.view,
      spin = view.wheels.map((o) => o.userData.spin.children[0])
    return [
      g.vehicle.telemetry.speedKph,
      g.vehicle.telemetry.slipAngle,
      g.psi,
      ...spin.map((m) =>
        Math.round(
          1000 *
            (m.material.compression?.w ??
              Number(m.material.positionNode != null)),
        ),
      ),
    ]
  }
  window.stage = (name) => {
    restoreCamera()
    if (name === 'stand') {
      light(0.71)
      drive(14)
      pose(-2.4, -0.38, -2.27, -0.83, -0.67, -1.22, 40)
    }
    if (name === 'slide') {
      drive(59, 1)
      drive(9, 1, 0.49, 0, 0.51)
      drive(10, 0.95, 0.68, 0, 0.46)
    }
    if (name === 'bite') {
      pose(-2.86, -0.36, -2.45, -0.87, -0.65, -1.26, 42)
    }
    if (name === 'pull') {
      drive(12, 0.93, 0.39)
    }
    if (name === 'foot') {
      pose(-3.01, -0.21, -0.56, -0.89, -0.59, -0.98, 41)
    }
    if (name === 'reflow') {
      drive(39, 0.87, -0.3)
    }
    return inspect()
  }
}
