// Build balanced, contact-free medal runs with ordinary inputs and the
// current driving physics. Never move a car once the clock has started.
;() => {
  const g = game
  const clamp = (x, a, b) => Math.min(b, Math.max(x, a))
  const cm = (v) => Math.round(v * 10000) / 10000
  const models = ['pickup', 'wagon', 'buggy']
  window.stage = async (key) => {
    const [
      region,
      index,
      off,
      slow,
      fast,
      anticipate,
      boost,
      grip,
      bias,
      lead,
    ] = key.split('_')
    const level = +index,
      start = +off,
      body = models[level]
    if (g.settings.region !== region) await g.changeRegion(region, true)
    if (g.settings.vehicle.body !== body) {
      g.settings.vehicle.body = body
      g.applyBodyTuning()
      g.rebuildVehicleView()
    }
    if (g.sprint.active) g.restartRun(true)
    else {
      if (!g.menu.isOpen) g.menu.toggle()
      document.querySelector('.sprint-pause button').click()
    }
    const run = g.sprint.run,
      course = run.course
    if (!g.sprint.active || run.started || course.id !== region)
      throw Error('Bad course')
    const gate = course.gates[0]
    const yaw = Math.atan2(gate.dx, gate.dz)
    const ahead = [1.5, 2.25, 4.5][level]
    const x = course.x + gate.dz * start + ahead * gate.dx,
      z = course.z - gate.dx * start + ahead * gate.dz
    g.placeOnCourse(x, z, yaw, 0)
    run.x = x
    run.z = z
    drive(55)
    let frames = [],
      next = 0,
      maxRoll = 0,
      air = 0,
      bad = 0,
      high = 0
    const snap = () => {
      const p = g.curPos,
        q = g.curQuat,
        t = g.vehicle.telemetry,
        w = g.vehicle.wheels
      const data = [
        run.clock,
        p.x,
        p.y,
        p.z,
        q.x,
        q.y,
        q.z,
        q.w,
        t.speedKph,
        t.slipAngle,
        w[0].steer,
        ...w.map((a) => a.y),
        w.reduce((mask, a, i) => mask | (a.contact ? 1 << i : 0), 0),
        g.input.vehicle.brake,
      ]
      if (!data.every(Number.isFinite)) throw Error(JSON.stringify(data))
      frames.push(data.map(cm))
    }
    snap()
    for (let i = 0; i < 2850 && !run.done; i++) {
      const p = g.curPos,
        t = g.vehicle.telemetry
      const j = run.index,
        q = run.target,
        n = course.gates[j + 1]
      const d = Math.hypot(q.x - p.x, q.z - p.z)
      const late = region === 'badayer' && j >= 7
      const length = late && lead ? +lead : +anticipate || 1.37
      const ahead = n
        ? Math.max(0, Math.min(lead && late ? 66 : 49, t.speed * length) - d)
        : 0
      const lateral =
        start * 0.72 * (+grip || 1) +
        (late ? (+bias || 0) * (j === 7 ? 0.41 : j === 8 ? 1 : 0.7) : 0)
      const targetX = q.x + q.dz * lateral + (n?.dx || 0) * ahead
      const targetZ = q.z - q.dx * lateral + (n?.dz || 0) * ahead
      const delta =
        Math.atan2(targetX - p.x, targetZ - p.z) -
        Math.atan2(g.forward.x, g.forward.z)
      const error = Math.atan2(Math.sin(delta), Math.cos(delta))
      const steer = clamp(1.78 * error - 0.21 * (t.yawRate || 0), -1, 1)
      const corner = Math.min(37, Math.abs(error) * 34)
      const limit = Math.max(38, (j < 3 ? +fast : +slow) - corner)
      const throttle = t.speedKph > limit ? 0 : +boost || 1
      const brake = clamp((t.speedKph - limit - 5) / 28, 0, 0.87)
      drive(1, throttle, steer, brake)
      if (t.wheelsOnGround === 0) air++
      if (t.speedKph > high) high = t.speedKph
      if (Math.abs(t.rollAngle) > maxRoll) maxRoll = Math.abs(t.rollAngle)
      if (i & 1 || run.done) snap()
      if (
        run.recoveries ||
        run.clock - (run.split || 0) > 16 ||
        Math.abs(t.rollAngle) > 1.32 ||
        !g.running
      ) {
        bad = 1
        break
      }
    }
    window.raceData =
      run.done && !bad && frames.length > 25
        ? {
            key,
            body,
            region,
            level,
            time: run.clock,
            splits: run.splits,
            frames,
          }
        : null
    logbook.length = 0
    return [
      run.done && !bad ? 1 : 0,
      run.index,
      cm(run.clock),
      cm(maxRoll),
      cm(air / 30),
      cm(high),
      run.recoveries,
    ]
  }
}
