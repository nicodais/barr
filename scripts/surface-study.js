// Compare identical lighting, viewpoints and control timings across both
// APIs. All views use the actual game materials and world coordinate system.
;() => {
  const g = game
  const f = (v) => +v.toFixed(3)
  window.stage = (name) => {
    restoreCamera()
    if (name === 'noon') {
      light(0.45)
      drive(22)
    }
    if (name === 'rise') {
      light(0.182)
      drive(4)
      pose(-4.6, -0.08, 4.9, 0.2, 0.05, 0, 52)
    }
    if (name === 'dusk') {
      light(0.785)
      drive(6)
    }
    if (name === 'start') {
      light(0.785)
      drive(12)
      pose(0.5, 0.68, -6.7, 0.12, -0.3, -1.7, 58)
    }
    if (name === 'rush') {
      drive(65, 1)
    }
    if (name === 'turn') {
      drive(14, 0.95, -0.63, 0, 0.55)
    }
    if (name === 'low') {
      pose(4.12, 0.17, -3.7, 0.54, -0.46, -1, 51)
    }
    if (name === 'trail') {
      drive(12, 0.75, 0.27)
      pose(-1.3, 0.47, -5.59, -0.4, -0.81, -3.72, 58)
    }
    if (name === 'fall') {
      drive(75, 1)
    }
    if (name === 'sun') {
      light(0.345)
      drive(38, 1)
    }
    if (name === 'crest') {
      light(0.74)
      drive(110, 1)
    }
    if (name === 'late') {
      light(0.865)
      drive(18, 1)
    }
    if (name === 'night') {
      light(0.93)
      drive(20, 1)
    }
    return [
      g.rig.fog.near,
      g.rig.fog.far,
      g.timeOfDay.state.haze,
      g.sunDir.y,
      g.vehicle.telemetry.speedKph,
      g.vehicle.telemetry.slipAngle,
    ].map(f)
  }
}
