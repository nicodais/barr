// Run through rally-study.py --mobile --cold. 'trail' stages a checkpoint
// approach. 'drive' records real contacts across a tile seam in Free Roam
// or Dune Bash. The input is deterministic, terrain and traffic remain live.
;() => {
  const g = game
  const assert = (value, msg) => {
    if (!value) throw Error(msg)
  }
  const nav = () => {
    const maps = document.querySelectorAll('#ui .mini-map')
    assert(
      maps.length === 1 && maps[0].getBoundingClientRect().width > 0,
      'Minimap missing',
    )
    assert(
      getComputedStyle(maps[0]).pointerEvents === 'none',
      'Map blocks steering',
    )
  }
  window.stage = async (name) => {
    if (name === 'trail') {
      const run = g.challenge.run
      drive(15, 0.6)
      const target = run.target,
        spot = run.spots[target]
      g.placeOnCourse(spot.x, spot.z, 0, 0)
      drive(45, 0.2)
      nav()
      assert(
        run.index === 1 && run.has(target) && run.target !== target,
        'Flag or next target missing',
      )
      const next = run.target
      g.wear.hitPart('shell', 100)
      drive(1)
      assert(
        g.extreme.destroyed && !g.damageHud.respawn.hidden,
        'Recovery did not start',
      )
      drive(164)
      assert(
        !g.extreme.destroyed && run.has(target) && run.index === 1,
        'Tow lost a flag',
      )
      assert(
        run.target !== target &&
          document.querySelector('.challenge-detail')?.textContent,
        'Guidance lost',
      )
      nav()
      return { target, next, after: run.target, flags: run.index }
    }
    if (name === 'tour') {
      // Follow the same throttle, turn, slide and four actual draws on
      // each map without navigating away or recreating the renderer.
      const visits = []
      for (const area of [
        'fossilrock',
        'badayer',
        'lahbab',
        'liwa',
        'fossilrock',
      ]) {
        let change
        if (g.settings.region !== area) {
          const done = watchPrograms(g, () => -1)
          const start = performance.now()
          try {
            await g.changeRegion(area, true)
          } finally {
            const ms = performance.now() - start
            change = { ms, ...done() }
          }
          assert(g.settings.region === area, 'Cannot enter ' + area)
          g.restartRun(true)
        }
        const startDrive = performance.now()
        const r = await window.stage('drive')
        visits.push({
          area,
          change,
          driveMs: performance.now() - startDrive,
          frames: r.frames,
          builds: r.builds,
          lookups: r.lookups,
          programs: r.closing,
          crossings: r.crossings,
          end: logbook.at(-1),
        })
      }
      return visits
    }
    assert(name === 'drive', 'Unknown route')
    let peak = 0,
      slip = 0,
      landings = 0,
      crossings = 0,
      air = false
    const transitions = []
    let x = Math.floor(g.curPos.x / 128),
      z = Math.floor(g.curPos.z / 128)
    const frames = [],
      spikes = []
    let i = 0,
      afterSeam = false,
      sampledSlide = false,
      programs
    const finish = watchPrograms(g, () => i)
    const tick = () =>
      drive(
        1,
        1,
        i < 80 ? 0 : 0.26 * Math.sin((i - 80) * 0.041),
        0,
        i > 80 && i % 170 > 154 ? 0.63 : 0,
      )
    try {
      for (; i < 360; i++) {
        const slide = i >= 155 && !sampledSlide
        const render = i === 0 || afterSeam || slide || i === 359
        const start = performance.now()
        if (render) await liveFrame(tick)
        else tick()
        const work = +(performance.now() - start).toFixed(2)
        const t = g.vehicle.telemetry
        if (render || work > 50)
          (render ? frames : spikes).push([
            i,
            work,
            +g.curPos.x.toFixed(1),
            +g.curPos.z.toFixed(1),
          ])
        sampledSlide ||= slide
        afterSeam = false
        if (air && t.wheelsOnGround >= 2) landings++
        if (t.wheelsOnGround >= 2) air = false
        if (t.airborne) air = true
        peak = Math.max(peak, t.speedKph)
        slip = Math.max(slip, Math.abs(t.slipAngle))
        const nx = Math.floor(g.curPos.x / 128),
          nz = Math.floor(g.curPos.z / 128)
        if (nx !== x || nz !== z) {
          afterSeam = crossings === 0
          crossings++
          transitions.push([i, nx, nz, t.wheelsOnGround])
          x = nx
          z = nz
        }
      }
    } finally {
      programs = finish()
    }
    nav()
    assert(
      peak > 30 && crossings && slip > 0.04,
      'Drive did not exercise steering or a tile change',
    )
    assert(
      logbook.some((row) => row[5] === 4),
      'No grounded sample',
    )
    return {
      peak,
      slip,
      landings,
      crossings,
      transitions,
      ...programs,
      frames,
      spikes,
      jump: g.stats.jumpBest,
      drift: g.stats.driftBest,
    }
  }
}
