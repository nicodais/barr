// Run in rally-study.py on mobile Dune Bash. Alternate normal impact
// presentation with a control that submits the whole scene before yielding.
// This measures JS and synchronous rendering work, never screen latency.
;() => {
  const g = game
  const wear = g.wear
  const panel = g.damageHud.respawn
  const meter = wear.meter
  const update = g.terrain.update
  let defer, terrainCalls
  wear.meter = (now) => {
    meter(now)
    if (!defer) wear.towPending = false
  }
  g.terrain.update = function (...args) {
    terrainCalls++
    return update.apply(this, args)
  }
  window.stage = async () => {
    const samples = { scene: [], timer: [] }
    // Prime the existing driving materials before the comparison.
    await liveFrame(() => drive(1, 1))
    for (const first of [true, false, false, true, false, true]) {
      defer = first
      drive(23, 1)
      await liveFrame(() => drive(1, 1))
      terrainCalls = 0
      wear.hitPart('shell', 100)
      await liveFrame(() => {
        const start = performance.now()
        drive(1, 1)
        const ms = performance.now() - start
        if (
          !g.extreme.destroyed ||
          panel.hidden ||
          !panel.textContent.includes('5')
        )
          throw Error('Missing timer')
        if (first !== (terrainCalls === 0))
          throw Error('Unexpected scene work on impact')
        samples[first ? 'timer' : 'scene'].push(ms)
      })
      drive(1)
      if (!terrainCalls) throw Error('Missing animation')
      drive(150)
      if (!panel.hidden || g.extreme.destroyed || wear.health !== 100)
        throw Error('Failed repeated tow')
    }
    g.terrain.update = update
    wear.meter = meter
    return samples
  }
}
