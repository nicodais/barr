// Plays without warping or editing the score, including on a physical GPU.
;() => {
  const g = game,
    mode = g.challenge
  if (!mode) throw Error('No side event')
  const run = mode.run,
    hunt = mode.id === 'roam'
  let i = 0,
    held = 0,
    recoveries = 0,
    previous = -1,
    reached = [],
    trapped = []
  const check = (ok, msg) => {
    if (!ok) throw Error(msg)
  }
  function aim() {
    const t = g.vehicle.telemetry
    if (hunt) {
      const p = g.curPos
      const dest = run.spots[run.target]
      const angle =
        Math.atan2(dest.x - p.x, dest.z - p.z) -
        Math.atan2(g.forward.x, g.forward.z)
      const delta = Math.atan2(Math.sin(angle), Math.cos(angle))
      const steer = Math.max(
        -1,
        Math.min(1, 1.62 * delta - 0.25 * (t.yawRate || 0)),
      )
      const pace = Math.max(
        34,
        Math.min(110, 108 - Math.abs(delta) * 74, 55 + run.distance * 0.64),
      )
      drive(
        1,
        t.speedKph < pace ? 1 : 0,
        steer,
        Math.min(0.6, Math.max(0, (t.speedKph - pace - 3) / 34)),
      )
    } else {
      const cycle = i % 232
      const slide = cycle >= 96 && cycle < 127
      const coast = cycle >= 146 && cycle < 171
      drive(
        1,
        coast ? 0 : slide ? 0.78 : 1,
        (Math.floor(i / 232) % 2 ? -1 : 1) *
          (slide ? 0.63 : cycle < 95 ? 0.055 : cycle < 145 ? -0.29 : 0),
        0,
        slide && cycle < 112 ? 0.72 : 0,
      )
    }
    if (hunt && run.index !== previous) {
      previous = run.index
      reached.push([
        previous,
        run.target,
        Math.round(run.elapsed),
        Math.round(t.speedKph),
        Math.round(g.curPos.x),
        Math.round(g.curPos.z),
      ])
    }
    if (t.speedKph < 3) held++
    else held = 0
    if (held > 132 && !run.done) {
      if (trapped.length < 4)
        trapped.push([
          Math.round(run.elapsed),
          Math.round(g.curPos.x),
          Math.round(g.curPos.z),
          t.pitchAngle,
          t.rollAngle,
          run.target,
        ])
      g.recoverVehicle()
      held = 0
      recoveries++
    }
    i++
  }
  function stats() {
    return {
      t: run.elapsed,
      reached,
      trapped,
      found: run.found,
      index: run.index,
      precise: run.precise,
      score: run.result,
      medal: run.medal,
      peak: run.peak,
      bonus: run.bonus,
      lost: run.lost,
      reset: recoveries,
      pb: run.record,
      done: run.done,
      duration: g.highlights.duration,
      target: run.target,
      pos: [g.curPos.x, g.curPos.z].map(Math.round),
    }
  }
  window.stage = (s) => {
    if (s === 'start') {
      check(!run.started && run.elapsed === 0, 'Clock started on approach')
      return [
        mode.id,
        g.settings.region,
        g.settings.duneBash,
        run.spots || run.limits,
      ]
    }
    if (s === 'brake') {
      // Let stunts form, then settle the car before using the foot brake.
      for (let j = 0; j < 1100 && !run.done && !run.cashouts; j++) {
        if (g.skillLine.points > 200) drive(1, 0, 0, 0.72)
        else aim()
      }
      check(
        run.cashouts > 0 && run.result > 0,
        'Foot brake never banked ' + JSON.stringify(stats()),
      )
      return [run.cashouts, run.result, run.elapsed]
    }
    if (s === 'pause') {
      const was = run.elapsed,
        pt = g.curPos.clone()
      g.menu.toggle()
      drive(4, 1)
      check(
        g.paused && run.elapsed === was && pt.distanceTo(g.curPos) < 0.001,
        'Pause advanced game',
      )
      return stats()
    }
    if (s === 'resume') {
      g.menu.toggle()
      drive(3, 0.6)
      check(!g.paused, 'Resume failed')
      return stats()
    }
    if (s === 'finish') {
      check(
        run.done && !g.finish.element.hidden && run.result > 0,
        'No completed challenge ' + JSON.stringify(stats()),
      )
      const prev = run.result
      drive(2, 1)
      check(g.paused && run.result === prev, 'Finish advanced score')
      return stats()
    }
    if (s === 'film') {
      g.finish.element.querySelector('.lap-watch').click()
      drive(4)
      check(g.highlights.active, 'No film')
      return stats()
    }
    if (s === 'retry') {
      if (g.highlights.active) g.highlights.close()
      const old = run.result
      g.finish.element.querySelector('.lap-retry').click()
      drive(10)
      const fresh = mode.run
      check(
        fresh !== run &&
          !fresh.done &&
          !fresh.started &&
          fresh.elapsed === 0 &&
          fresh.result === 0 &&
          fresh.previous === old &&
          g.finish.element.hidden,
        'Retry leaked',
      )
      return 'verified'
    }
    const n = Number(s) * 30
    check(Number.isFinite(n), 'Unknown test')
    for (let j = 0; j < n && !run.done; j++) aim()
    return stats()
  }
}
