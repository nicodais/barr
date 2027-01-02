// In one tab, unload a real area, restart, recover and take control.
// Simulate fixed ticks and render at both the spawn and the first landmark.
;(() => {
  const g = game
  const input = g.input
  const r = g.rig.renderer
  const check = (ok, message) => {
    if (!ok) throw Error(message)
  }
  const taps = []
  document.addEventListener('pointerdown', (event) => {
    if (!event.isTrusted || event.pointerType !== 'touch') return
    const pad = {}
    input.touch.poll(pad, g.chase.camera, 1 / 30)
    taps.push([pad.steer, pad.throttle, pad.brake])
  })
  // Count dispose events on assets from both Three versions, including
  // hidden batches. Never keep a strong reference across two visits.
  const old = []
  async function change(region) {
    const all = new Set()
    const released = new Set()
    let duplicates = 0
    const done = (e) => {
      if (released.has(e.target)) duplicates++
      released.add(e.target)
    }
    g.worldProps.traverse((o) => {
      if (!o.isMesh) return
      all.add(o.geometry)
      if (o.isInstancedMesh) all.add(o)
      for (const material of [o.material].flat()) all.add(material)
    })
    for (const item of all) item.addEventListener('dispose', done)
    await g.changeRegion(region, true)
    const missed = {}
    const refs = []
    for (const item of all) {
      item.removeEventListener('dispose', done)
      if (!released.has(item)) missed[item.type] = (missed[item.type] || 0) + 1
      if (window.WeakRef) refs.push(new WeakRef(item))
    }
    old.push(refs)
    return { count: all.size, released: released.size, duplicates, missed }
  }
  window.restartArea = async (region) => {
    const stats = region ? await change(region) : null
    g.restartRun(true)
    if (region) check(g.settings.region === region, 'Region did not change')
    logbook.length = 0
    drive(9)
    await liveFrame(() => Desert.draw())
    const pt = g.regionPois()[0]
    const cam = g.chase.camera
    const y = g.groundAt(pt.x, pt.z)
    cam.position.set(pt.x + 24, y + 18, pt.z - 24)
    cam.lookAt(pt.x, y + 3, pt.z)
    await liveFrame(() => Desert.draw())
    drive(8)
    if (region) {
      g.wear.hitPart('shell', 100)
      drive(1)
      check(g.extreme.destroyed && !g.damageHud.respawn.hidden, 'Missing tow')
      drive(149)
      check(g.extreme.destroyed, 'Short tow')
      drive(2)
      check(!g.extreme.destroyed && g.wear.health === 100, 'Failed repair')
    }
    await liveFrame(() => Desert.draw())
    check(!g.choosing && !g.paused && !Desert.contextLost, 'Lost game')
    check(document.querySelectorAll('.mini-map').length === 1, 'Duplicate map')
    taps.length = 0
    input.update = controlsUpdate
    return stats
  }
  window.restartPedal = (held) => {
    // The raw input releases immediately. The vehicle deliberately ramps
    // down at 5.5 units per second, so allow six ticks plus one for rounding.
    if (!held) {
      const pad = {}
      check(!input.touch.poll(pad, g.chase.camera, 1 / 30), 'Stuck pad')
    }
    drive(held ? 24 : 7)
    const { throttle } = input.vehicle
    if (held) {
      check(throttle > 0.5 && g.vehicle.telemetry.speedKph > 1, 'Lost throttle')
    } else {
      check(throttle === 0, 'Stuck throttle')
      check(
        taps.length === 2 && taps[0][0] === -1 && taps[1][2] === 1,
        'Lost tap ' + JSON.stringify(taps),
      )
      input.update = () => {}
    }
  }
  window.restartSnapshot = () => ({
    ...restartCounts(),
    region: g.settings.region,
    memory: { ...r.info.memory },
    textureBudget: window.textureBudget?.(),
    oldReferences: old.map((refs) => refs.filter((ref) => ref.deref()).length),
    colliders: g.world.colliders.len(),
    programs: r.info.programs.length,
    taps,
  })
})()
