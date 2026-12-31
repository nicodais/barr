// A recovered Trail Hunt driver may return to a flag beyond the loaded area.
// Measure the collision rows left for the exact frame that unlocks controls.
;() => {
  const g = game
  const hunt = g.challenge.run
  const terrain = g.terrain
  const build = terrain.createCollider
  const clock = document.querySelector('.challenge-time')
  let atImpact
  let rows = 0,
    count = 0
  terrain.createCollider = function (tile) {
    count++
    if (!tile.heights) rows += 65 - (tile.progress || 0)
    return build.call(this, tile)
  }
  const assert = (v, why) => {
    if (!v) throw Error(why)
  }
  window.stage = (name) => {
    if (name === 'hit') {
      drive(36, 1)
      const far = hunt.spots.map(({ x, z }) =>
        Math.hypot(x - g.curPos.x, z - g.curPos.z),
      )
      hunt.checkpoint = far.indexOf(Math.max(...far))
      hunt.found = 1 << hunt.checkpoint
      g.wear.hitPart('motor', 100)
      drive(1)
      assert(g.extreme.destroyed, 'No tow')
      atImpact = clock.textContent
      return [hunt.restartPoint(), far[hunt.checkpoint], atImpact]
    }
    if (name === 'mid') {
      drive(75, 1)
      assert(g.extreme.destroyed, 'Tow ended early')
      const status = document
        .querySelector('.challenge-status')
        .getBoundingClientRect()
      const panel = g.damageHud.respawn.getBoundingClientRect()
      assert(
        status.height && panel.top > status.bottom,
        'Recovery covers clock',
      )
      assert(clock.textContent !== atImpact, 'Frozen race clock')
      return [g.view.root.visible, g.wear.towProgress, clock.textContent]
    }
    if (name === 'return') {
      drive(74, 1)
      const p = hunt.restartPoint()
      assert(g.extreme.destroyed, 'Tow ended early')
      rows = count = 0
      const t = performance.now()
      drive(1, 1)
      const ms = performance.now() - t
      assert(
        !g.extreme.destroyed &&
          g.wear.health === 100 &&
          !hunt.resets &&
          !terrain.towTiles,
        'Stuck or penalised',
      )
      assert(Math.hypot(g.curPos.x - p.x, g.curPos.z - p.z) < 1, 'Wrong flag')
      const data = { rows, count, ms }
      drive(45, 1)
      assert(g.vehicle.telemetry.speedKph > 3, 'No drive after tow')
      return data
    }
  }
}
