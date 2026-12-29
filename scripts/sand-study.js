() => {
  const g = game,
    bed = g.terrain.surface
  let rain = 0
  const drop = bed.deposit
  bed.deposit = (...a) => {
    rain++
    drop(...a)
  }
  window.stage = (name) => {
    restoreCamera()
    if (name === 'sunrise') {
      light(0.135)
      drive(12)
    }
    if (name === 'rolling') {
      light(0.785)
      drive(39, 0.51)
      drive(15)
      pose(-1, 0.82, -5.05, -0.86, -0.8, -4.8, 53)
    }
    if (name === 'roost') {
      drive(45, 1)
      drive(16, 1, 0.71, 0, 0.19)
      pose(-4.75, 0.47, -4.9, -0.35, -0.11, -1, 55)
    }
    if (name === 'slide') {
      light(0.78)
      drive(62, 1)
      drive(18, 1, 0.48, 0, 0.41)
    }
    if (name === 'kick') {
      pose(-5, 0.52, -4, 0, 0.05, -0.6, 60)
    }
    if (name === 'cut') {
      drive(16, 0, 0, 1)
      pose(-1, 0.47, -5.78, -1, -0.86, -3.39, 46)
    }
    if (name === 'track') {
      drive(22, 0, 0, 1)
      pose(-0.7, -0.36, -5.24, 0.86, -0.65, -2.65, 51)
    }
    if (['sand', 'road', 'mixed'].includes(name)) {
      g.restartRun(true)
      g.setPressure(name)
      drive(174)
      drive(39, 0.66)
      drive(30, 0, 0, 0.52)
      drive(45)
      pose(-1, -0.31, -4.7, -0.34, -0.81, -3.07, 48)
    }
    if (name === 'parked') {
      for (let i = 0; i < 95 && g.vehicle.telemetry.speedKph > 3; i++)
        drive(1, 0, 0, 1)
      drive(50)
      pose(-0.76, 0.17, -4.6, -0.57, -0.8, -3.15, 55)
    }
    let up = 0,
      down = 0,
      deep = 0
    for (const c of bed.marks.values()) {
      deep = Math.min(c.depth, deep)
      if (c.depth > 0) up++
      if (c.depth < 0) down++
    }
    return [rain, g.psi, up, down, deep, g.sandSpray.mesh.visible]
  }
}
