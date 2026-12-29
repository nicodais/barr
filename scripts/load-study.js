// Drive reproducibly into a slide and instrument both axles. Real Rapier body,
// suspension and bed. Captures use the current renderer and interpolated poses.
;() => {
  const g = game,
    car = g.vehicle,
    c = car.controller,
    t = car.telemetry
  const n = (x) => +x.toFixed(4)
  const a = (f) => car.wheels.map((w, i) => n(f(w, i)))
  const since = () => {
    const s = car.soil
    const rot = car.body.rotation(),
      forward = g.forward
    const yaw = car.body.angvel().y
    const b = g.terrain.surface
    const level = car.wheels.map((w, i) =>
      b.heightOffsetAt(w.contactX, w.contactZ),
    )
    return {
      speed: n(t.speedKph),
      slip: n(t.slipAngle),
      yaw: n(yaw),
      pitch: n(t.pitchAngle),
      roll: n(t.rollAngle),
      contact: t.wheelsOnGround,
      pos: [n(g.curPos.x), n(g.curPos.y), n(g.curPos.z)],
      psi: g.psi,
      soft: n(t.surfaceSoftness),
      steer: n(car.steerAngle),
      loads: a((w, i) => c.wheelSuspensionForce(i) || 0),
      shocks: a((w) => w.compression),
      sinks: a((w, i) => car.sandSink[i]),
      side: a((w, i) => c.wheelSideImpulse(i) || 0),
      surface: a((w, i) => level[i]),
      ...(s
        ? {
            drag: n(s.drag),
            bank: n(s.bank),
            heave: n(s.heave),
            cut: a((w, i) => s.wheels[i].cut),
            shear: a((w, i) => s.wheels[i].shear),
          }
        : {}),
    }
  }
  window.stage = async (name) => {
    restoreCamera()
    const input = (frames, throttle, steer = 0, hand = 0, brake = 0) =>
      drive(frames, throttle, steer, brake, hand)
    switch (name) {
      case 'stand':
        light(0.78)
        input(15, 0)
        return [car.tuning, Object.keys(g.terrain.surface), since()]
      case 'thrust':
        input(24, 1)
        break
      case 'advance':
        input(35, 1)
        break
      case 'flick':
        input(9, 1, 0.49, 0.51)
        break
      case 'side':
        input(10, 0.95, 0.68, 0.46)
        break
      case 'dig':
        pose(-4, 0.47, -4.24, -0.74, -0.42, -0.76, 49)
        break
      case 'catch':
        input(12, 0.95, 0.15)
        break
      case 'edge':
        pose(-4.85, -0.08, -3.61, 0, -0.43, -0.83, 56)
        break
      case 'lift':
        input(11, 0.46, -0.52)
        break
      case 'exit':
        input(32, 0.78)
        break
      case 'stop':
        input(50, 0, 0, 0, 1)
        break
      case 'settled':
        input(55, 0)
        break
      default:
        throw Error('Unknown stage ' + name)
    }
    const snap = since()
    if (!Number.isFinite(snap.speed) || !Number.isFinite(snap.yaw))
      throw Error('Invalid telemetry')
    return snap
  }
}
