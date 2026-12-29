// Hold the vehicle in one drift, then advance a physics step per sun position to inspect
// the penumbra left inside the cut. Run via rally-study.py in Liwa.
;() => {
  const g = game
  let ready = false,
    previous = 0
  window.stage = (name) => {
    restoreCamera()
    if (!ready) {
      light(0.79)
      drive(5)
      drive(62, 1)
      drive(8, 1, 0.72, 0, 0.46)
      drive(12, 1, 0.56, 0, 0.62)
      ready = true
    }
    const [view, hour] = name.split('-')
    if (hour !== previous) {
      light(Number(hour) / 1000)
      drive(1, 1, 0.56, 0, 0.62, 60)
      previous = hour
    }
    const v = g.vehicle.telemetry
    const views = {
      chase: null,
      rear: [3.25, -0.11, -2.35, 0.98, -0.52, -1.19, 38],
      wake: [-0.09, 1, -5.83, 0.7, -0.64, -2, 51],
      tread: [0.57, 0.21, -4.66, 0.34, -0.89, -3.98, 54],
      wall: [-3.45, -0.33, -3.15, -0.86, -0.59, -1.04, 43],
      turn: [-2.08, 0.24, -4.06, 0.34, -0.58, -2.42, 45],
      side: [3.53, 0.18, -4.21, 1.18, -0.46, -1.96, 46],
    }
    if (views[view]) pose(...views[view])
    return [v.speedKph, v.slipAngle, ...g.sunDir.toArray()]
  }
}
