;() => {
  const g = game
  let incidents = []
  const recovered = g.vehicle.onRecover
  g.vehicle.onRecover = (reason) => {
    incidents.push([reason, Math.round(g.curPos.x), Math.round(g.curPos.z)])
    recovered(reason)
  }
  const place = g.placeOnCourse.bind(g)
  g.placeOnCourse = (...args) => {
    const p = g.curPos,
      t = g.vehicle.telemetry
    incidents.push([
      'place',
      Math.round(p.x),
      Math.round(p.z),
      +t.rollAngle.toFixed(1),
      Math.round(t.speedKph),
      g.sprint.run?.index,
    ])
    return place(...args)
  }
  const clamp = (x, a = -1, b = 1) => Math.min(b, Math.max(a, x))
  const run = () => g.sprint.run
  const api = () => [
    g.sprint.active,
    run()?.index,
    run()?.clock.toFixed(2),
    run()?.recoveries,
    g.paused,
    g.finish.element.hidden,
  ]
  const report = () =>
    [
      ...api(),
      ...document.querySelectorAll('.sprint-status,.sprint-mark,.sprint-toast'),
    ].map((o) =>
      o?.nodeType
        ? Object.values(o.getBoundingClientRect().toJSON())
            .slice(0, 4)
            .map(Math.round)
        : o,
    )
  const progress = (target) => {
    let s = run(),
      last = 0,
      count = 0
    for (let i = 0; i < 2500 && !s.done && s.index < target; i++) {
      const p = g.curPos,
        q = s.target,
        n = s.course.gates[s.index + 1],
        t = g.vehicle.telemetry
      const yaw = Math.atan2(g.forward.x, g.forward.z)
      const d = Math.hypot(q.x - p.x, q.z - p.z)
      const ahead = n ? Math.max(0, Math.min(42, t.speed * 1.26) - d) : 0
      const direction = Math.atan2(
        q.x - p.x + (n?.dx || 0) * ahead,
        q.z - p.z + (n?.dz || 0) * ahead,
      )
      const angle = Math.atan2(
        Math.sin(direction - yaw),
        Math.cos(direction - yaw),
      )
      const steer = clamp(1.8 * angle - t.yawRate * 0.22 || 1.8 * angle)
      const max =
        (s.index < 3 ? (s.course.id === 'liwa' ? 146 : 117) : 86) -
        Math.min(41, Math.abs(angle) * 38)
      const throttle = t.speedKph > max ? 0 : 1
      const brake = clamp((t.speedKph - max - 6) / 30, 0, 0.81)
      drive(1, throttle, steer, brake)
      if (s.recoveries !== count) {
        count = s.recoveries
        last = s.clock
      }
      if (s.recoveries > 2) break
      if (s.clock - Math.max(last, s.splits.at(-1) || 0) > 14) break
    }
    if (!s.done && s.index < target)
      throw Error(
        'Stalled at ' +
          JSON.stringify([
            api(),
            g.curPos,
            incidents,
            g.vehicle.telemetry.speedKph,
            g.vehicle.telemetry.wheelsOnGround,
          ]),
      )
  }
  let shared
  window.stage = async (label) => {
    const name = label.split('_').at(-1)
    const pack = g.sprint.pack
    if (name === 'pack') {
      await pack.ready
      drive(24)
      if (
        !pack.racing ||
        pack.draw() !== 4 ||
        !pack.root.visible ||
        g.sprint.rival.node?.visible
      )
        throw Error('Incorrect pack state')
      if (shared && shared !== pack.root) throw Error('Duplicate opponents')
      shared = pack.root
    }
    if (name === 'alone' || name === 'again') {
      g.menu.toggle()
      drive(2)
      document.querySelector('.pack-switch input').click()
      await pack.ready
      g.menu.close()
      drive(5)
      if (
        pack.racing !== (name === 'again') ||
        pack.root.visible !== pack.racing
      )
        throw Error('Race toggle has not taken effect')
      if (!pack.racing && pack.audio.count !== 0) throw Error('Audio leak')
    }
    if (name === 'review') {
      g.finish.element.querySelectorAll('.finish-actions button')[1].click()
      drive(12)
      if (!g.highlights.state?.sprint || !g.highlights.active)
        throw Error('Sprint replay failed')
      if (g.highlights.state.sprint.time >= run().clock - 0.5)
        throw Error('Replay already over')
      if (pack.racing && !pack.root.visible) throw Error('No rivals in replay')
    }
    if (name === 'back') {
      if (!g.highlights.active) throw Error('No live replay')
      document.querySelector('.review-exit').click()
      drive(2)
      if (g.finish.element.hidden || !g.paused) throw Error('Lost result')
    }
    if (name === 'start') {
      if (!g.sprint.active || run().started)
        throw Error('Bad initial state ' + api())
    }
    if (name === 'open') {
      document.querySelector('.sprint-button').click()
      drive(10)
    }
    if (name === 'roll') drive(62, 1)
    if (name === 'jump') drive(89, 1)
    if (name === 'turn') progress(4)
    if (name === 'drift') progress(6)
    if (name === 'sprint' || name.endsWith('-run')) {
      if (name.endsWith('-run')) {
        const id = name.split('-')[0]
        if (g.settings.region !== id) await g.changeRegion(id, true)
        g.menu.toggle()
        drive(2)
        document.querySelector('.sprint-pause button').click()
        drive(15)
        if (!g.sprint.active) throw Error('No sprint for ' + id)
      }
      await pack.ready
      progress(10)
      drive(3)
      if (!g.paused || g.finish.element.hidden || !run().done || !run().best)
        throw Error('Bad finish ' + api())
      if (pack.racing) {
        const place = g.finish.element.querySelector('.sprint-result strong')
        if (place?.textContent !== 4 - run().medal + '/4')
          throw Error('Incorrect result position')
        if (pack.audio.count !== 0) throw Error('Still racing after the finish')
      }
    }
    if (name === 'watch') {
      g.finish.element.querySelectorAll('.finish-actions button')[1].click()
      drive(3)
      if (!g.highlights.active) throw Error('Replay not available from results')
      document.querySelector('.review-exit').click()
      drive(2)
      if (g.finish.element.hidden || !g.paused) throw Error('Lost result')
    }
    if (name === 'retry') {
      g.finish.element.querySelector('.finish-actions button').click()
      drive(25)
      if (g.paused || run().started || !run().best?.splits.length)
        throw Error('Retry lost record ' + api())
    }
    if (name === 'ghost') {
      const rival = g.sprint.rival
      if (!rival.available) throw Error('No personal best on retry')
      for (let j = 0; j < 80 && !rival.node; j++)
        await new Promise((r) => setTimeout(r, 70))
      drive(74, 0.61)
      if (!rival.node?.visible)
        throw Error(
          'No ghost ' + JSON.stringify([g.curPos, rival.node?.position]),
        )
      const saved = Desert.ghosts
      Desert.ghosts = () => false
      drive(1, 0.74)
      if (rival.node.visible) throw Error('Disabled ghost still visible')
      Desert.ghosts = saved
      drive(1, 0.74)
      return [
        report(),
        rival.node.geometry.index.count / 3,
        rival.node.position.distanceTo(g.renderPos),
        rival.node.material.opacity,
      ]
    }
    if (name === 'split') {
      progress(1)
      if (run().delta === null) throw Error('No split')
    }
    if (name === 'recover') {
      if(!run().started){
        g.recoverVehicle()
        drive(1)
        if(run().recoveries||run().clock)throw Error('Penalty before launch')
        drive(15,1)
        if(!run().started)throw Error('Missing sprint launch')
      }
      const was = run().clock
      g.recoverVehicle()
      drive(1)
      if (run().clock < was + 2 || run().recoveries !== 1)
        throw Error('Bad reset')
    }
    if (name === 'notes') {
      if (!g.menu.isOpen) {
        g.menu.toggle()
        drive(2)
      }
      const chart = document.querySelector('.course-notes')
      if (
        chart.querySelectorAll('small bdi[dir="ltr"]').length !== 2 ||
        !document.querySelector('.sprint-pause strong bdi[dir="ltr"]')
      )
        throw Error('Ambiguous chart units')
      if (
        chart.hidden ||
        chart.querySelectorAll('circle').length !== 12 ||
        /NaN|Infinity/.test(chart.innerHTML)
      )
        throw Error('Missing route notes')
      document
        .querySelector('.sprint-pause')
        .scrollIntoView({ block: 'center', behavior: 'instant' })
    }
    if (name === 'menu') {
      g.menu.toggle()
      drive(3)
    }
    if (name === 'free') {
      if (!g.menu.isOpen) {
        g.menu.toggle()
        drive(1)
      }
      document.querySelectorAll('.sprint-pause button')[1].click()
      drive(20)
      if (g.sprint.active || g.paused || !g.settings.duneBash)
        throw Error('Could not return to free drive')
    }
    if (name === 'miss') drive(790, 1)
    const result = report()
    result.push(incidents)
    incidents = []
    return result
  }
}
