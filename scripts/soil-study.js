// Exercise the actual scene, its heightfields, collider streaming, all four
// patches and fixed-step contacts at different presentation frequencies.
;() => {
  const g = game,
    c = g.vehicle,
    s = c.soil,
    bed = g.terrain.surface
  const round = (v) => +v.toFixed(4)
  const home = [c.lastUprightPos.x, c.lastUprightPos.z, c.lastUprightYaw]
  let air = 0,
    flight = 0,
    apex = 0,
    landing = 0,
    turn = 0,
    bank = 0,
    roll = 0,
    depth = 0,
    work = 0,
    unloaded = 0,
    steps = 0
  const apply = s.apply
  s.apply = () => {
    const n = c.wheels.filter((w) => w.contact).length
    apply()
    steps++
    if (n === 0) {
      if (s.work !== 0 || s.heave !== 0 || s.bank !== 0)
        throw Error('Sand force when airborne')
      air++
      flight++
      apex = Math.max(apex, flight)
    } else {
      if (flight > 3) landing++
      flight = 0
      if (n < 4) unloaded++
    }
    bank = Math.max(bank, s.bank)
    turn = Math.max(turn, Math.abs(c.telemetry.slipAngle))
    roll = Math.max(roll, Math.abs(c.telemetry.rollAngle))
    depth = Math.max(depth, ...c.sandSink)
    work += s.work / 60
    if (
      !Number.isFinite(s.work + s.drag + s.heave) ||
      depth > 0.115 ||
      s.work < 0
    )
      throw Error('Unbounded contact')
  }
  window.stage = (name) => {
    const hz = Number(name.replace(/\D/g, ''))
    g.placeOnCourse(...home, 0)
    bed.clear()
    g.accumulator = 0
    air =
      flight =
      apex =
      landing =
      turn =
      bank =
      roll =
      depth =
      work =
      unloaded =
      steps =
        0
    // Equal input durations: step through a straight crest, turn in,
    // countersteer and accelerate again. All intervals land on exact ticks.
    const run = (duration, gas = 0, steer = 0, slide = 0) =>
      drive(Math.round(duration * hz), gas, steer, 0, slide, hz)
    run(1)
    run(2, 1)
    run(0.5, 0.96, 0.51, 0.4)
    run(0.5, 0.78, -0.32)
    run(1, 0.92)
    const end = [
      g.curPos.x,
      g.curPos.z,
      c.telemetry.speedKph,
      turn,
      bank,
      depth,
      work * 0.001,
    ].map(round)
    run(12, 1)
    if (Math.abs(steps - 17 * 60) > 1)
      throw Error('Physics fell behind at ' + hz + ' Hz, ' + steps + ' ticks')
    return {
      end,
      finish: [g.curPos.x, g.curPos.z, c.telemetry.speedKph].map(round),
      steps,
      air,
      apex,
      landing,
      unloaded,
      depth: round(depth),
      bank: round(bank),
      roll: round(roll),
      energy: Math.round(work / 1000),
      cells: bed.marks.size,
    }
  }
}
