;() => {
  const g = game
  const { stats } = g.carContacts
  let attempts = 0,
    errors = []
  function verify(ok, result) {
    if (!ok) errors.push(result)
    return result
  }
  window.stage = async (name) => {
    if (name === 'check') {
      if (errors.length) throw Error(JSON.stringify(errors))
      return 'All collisions passed'
    }
    // Free Drive starts on the same pad in all four deserts. Wait for
    // all three cars in the first daytime convoy before touching a pedal.
    if (name === 'parked') {
      light(0.42)
      const hits = stats.hits
      let gap = Infinity,
        motion = 0
      for (let j = 0; j < 660; j++) {
        drive(1)
        motion = Math.max(motion, Math.hypot(g.curPos.x, g.curPos.z))
        for (const a of g.dayTraffic.impacts.actors)
          if (a.active) gap = Math.min(gap, Math.hypot(a.x, a.z))
      }
      return verify(
        gap > 24 && gap < 40 && motion < 0.1 && hits === stats.hits,
        { gap, motion, hits: stats.hits - hits },
      )
    }
    const order = ['pickup', 'wagon', 'buggy']
    const i = order.indexOf(name)
    if (name === 'solo') {
      document.querySelector('.pack-switch input').click()
      drive(4)
      if (g.sprint.pack.racing || stats.active || g.sprint.pack.root.visible)
        throw Error('Solo mode still has opponents')
      return 'cleared'
    }
    if (i >= 0) {
      const pack = g.sprint.pack
      if (attempts++) g.restartRun(true)
      await pack.ready
      drive(12)
      if (!pack.racing || stats.active !== 3)
        throw Error('Missing rivals ' + JSON.stringify(stats))
      const grid = pack.root.children.filter((c) => c.isGroup)
      const v = grid[i].position.clone()
      const d = g.sprint.run.course.gates[0]
      const yaw = Math.atan2(d.dx, d.dz)
      // The silver start is directly on the lip of a dune. Approach it
      // from the crest. Further back the test vehicle jumps over its roof.
      const distance = i === 1 ? 7.6 : 12
      const x = v.x - distance * d.dx,
        z = v.z - distance * d.dz
      const grade =
        (g.groundAt(x + d.dx, z + d.dz) - g.groundAt(x - d.dx, z - d.dz)) * 0.5
      g.placeOnCourse(x, z, yaw, i === 1 ? grade : 0)
      drive(i === 1 ? 13 : 28)
      const seen = stats.hits
      const speed = 25
      g.vehicle.body.setLinvel(
        { x: d.dx * speed, y: i === 1 ? grade * speed : 0, z: d.dz * speed },
        true,
      )
      let minGap = 100,
        top = 0,
        slow = 200,
        alpha = 0,
        track = []
      for (let n = 0; n < 28; n++) {
        drive(1, 0.08)
        const delta = grid[i].position.clone().sub(g.curPos)
        const gap = d.dx * delta.x + d.dz * delta.z
        if (n % 3 === 0)
          track.push(
            [
              n,
              ...delta.toArray(),
              g.vehicle.telemetry.speedKph,
              g.sprint.run.clock,
              stats.hits,
            ].map((v) => +v.toFixed(2)),
          )
        minGap = Math.min(minGap, gap)
        const velocity = g.vehicle.telemetry.speedKph
        if (stats.hits === seen) top = Math.max(top, velocity)
        else {
          slow = Math.min(slow, velocity)
          if (grid[i].visible)
            alpha = Math.max(alpha, grid[i].children[0].material.opacity)
        }
      }
      const result = { name, top, slow, minGap, alpha, ...stats }
      const ok =
        stats.hits > seen &&
        stats.kind === 'medal' &&
        minGap >= 3 &&
        slow < top * 0.85 &&
        alpha >= 0.5
      return verify(ok, ok ? result : { ...result, track })
    }
    if (g.sprint?.active) g.restartRun(false)
    const night = name === 'night'
    light(night ? 0 : 0.42)
    drive(4)
    const src = night ? g.convoys : g.dayTraffic
    const actors = src.impacts.actors
    const a = actors.find((t) => t.active && Math.hypot(t.x, t.z) < 685)
    if (!a) throw Error('No traffic visible ' + name)
    const dx = Math.sin(a.yaw),
      dz = Math.cos(a.yaw)
    g.placeOnCourse(a.x - dx * 10, a.z - dz * 10, a.yaw, 0)
    drive(15)
    const b = actors[a.id]
    // A horizontal launch on a steep descent jumps clear over traffic.
    // Aim the same 38 m/s approach down the grade at the actual car.
    const approach = g.curPos.clone().set(b.x, b.y, b.z).sub(g.curPos)
    const seen = stats.hits
    g.vehicle.body.setLinvel(approach.setLength(38), true)
    let min = 100,
      top = 0,
      slow = 200
    for (let n = 0; n < 42; n++) {
      drive(1, 0.1)
      const c = actors[a.id],
        v = g.vehicle.telemetry.speedKph
      min = Math.min(min, Math.hypot(c.x - g.curPos.x, c.z - g.curPos.z))
      if (stats.hits === seen) top = Math.max(top, v)
      else slow = Math.min(slow, v)
    }
    const result = {
      name,
      min,
      top,
      slow,
      count: g.extremeCollisions.proxies.size,
      ...stats,
    }
    return verify(
      stats.hits > seen && stats.kind === name && min >= 2 && slow <= top * 0.9,
      result,
    )
  }
}
