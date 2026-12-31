// rally-study.py --cold --mobile --mode 1 --region fossilrock
//   --quality auto --script scripts/skyline-study.js --shots run
// Measure the opening sun window in the live world. Count a resident
// driving mesh and its horizon backup only once, even during promotion.
;() => {
  const { terrain, rig, world } = game
  function coverage() {
    const area = terrain.sand.uReliefArea.value
    const x0 = Math.round(area.x / 128)
    const z0 = Math.round(area.y / 128)
    const tiles = new Set()
    function add(x, z) {
      if (x >= x0 && x < x0 + 8 && z >= z0 && z < z0 + 8)
        tiles.add(x - x0 + (z - z0) * 8)
    }
    terrain.distant.sample((a, x, z) => add(x, z))
    for (const tile of terrain.chunks.values())
      if (tile.mesh) add(tile.cx, tile.cz)
    return tiles.size
  }
  window.stage = () => {
    const map = terrain.sand.uReliefMap.value
    let hulls = 0
    world.forEachCollider((c) => {
      if (c.shapeType() === 9) hulls++
    })
    const opening = {
      tiles: coverage(),
      pending: terrain.pending.length,
      hulls,
    }
    const update = rig.update
    const events = []
    let frame = 0
    rig.update = function (...args) {
      const version = map.version
      const start = performance.now()
      const result = update.apply(this, args)
      const ms = performance.now() - start
      if (version !== map.version)
        events.push([frame, Math.round(ms * 10) / 10, coverage()])
      return result
    }
    try {
      for (; frame < 120; frame++) drive(1, 1, frame < 80 ? 0 : 0.13)
    } finally {
      rig.update = update
    }
    return { opening, events }
  }
}
