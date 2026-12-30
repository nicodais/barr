// rally-study.py --cold --mobile --mode 1 --script scripts/opening-study.js --shots opening
// Compare with --root <previous dist>. This measures the first 900
// simulation frames, not GPU throughput. It doesn't submit a draw.
;() => {
  const g = game,
    d = Desert
  // Compare repairs against the actual full terrain builder after timing.
  function compareEdges() {
    if (!d.stitch) return 0
    let checks = 0
    for (const steps of [16, 32, 64]) {
      const cx = -2,
        cz = 3
      const tile = { cx, cz, edges: '1,1,1,1' }
      const geo = d.farTile(cx, cz, steps, undefined, undefined, tile)
      tile.mesh = { geometry: geo }
      geo.userData.resolution = steps
      for (const [west, east, south, north] of [
        [1, 2, 1, 1],
        [2, 1, 2, 2],
        [steps / 8, 2, 1, steps / 8],
        [1, 1, 1, 1],
      ]) {
        const edges = { west, east, south, north }
        if (!d.stitch({ revision: 0 }, tile, steps, edges, d.ground, 6))
          throw Error('Repair unavailable')
        tile.edges = Object.values(edges).join(',')
        const ref = d.farTile(cx, cz, steps, edges, undefined, { cx, cz })
        for (const key of ['position', 'normal', 'color']) {
          const expected = ref.attributes[key].array
          const got = geo.attributes[key].array
          for (let j = 0; j < got.length; j++)
            if (got[j] !== expected[j])
              throw Error(
                'Terrain mismatch ' + [steps, key, j, got[j], expected[j]],
              )
        }
        ref.dispose()
        checks++
      }
      geo.dispose()
    }
    return checks
  }
  window.stage = () => {
    let samples = 0,
      peaks = 0,
      frame = 0,
      hits = 0,
      peakMemory = 0
    const sample = d.sampleTile,
      stitch = d.stitch
    let meshes = 0,
      repairs = 0,
      saved = 0,
      missedRows = 0
    const rebuild = g.scatter.rebuildInstances
    let scenery = 0
    g.scatter.rebuildInstances = function (...args) {
      scenery++
      return rebuild.apply(this, args)
    }
    const initialPending = g.terrain.pending.length
    if (stitch)
      d.stitch = (...args) => {
        const changed = stitch(...args)
        if (changed) {
          repairs++
          saved += (args[2] + 1) ** 2
        }
        return changed
      }
    const update = g.terrain.sand.uReliefMap.value
    const first = update.version
    let horizonAtLaunch = 0
    g.terrain.distant.sample(() => horizonAtLaunch++)
    d.sampleTile = (tile, n, x, z, y, ink, height, paint, both) => {
      if (tile.cx !== undefined) meshes++
      if (n === 64 && !tile.tint) missedRows += 65 - (tile.filled || 0)
      sample(tile, n, x, z, y, ink, height, paint, (...args) => {
        frame++
        return both(...args)
      })
    }
    const timings = []
    for (let i = 0; i < 900; i++) {
      frame = 0
      const start = performance.now()
      drive(1, 1, i < 140 ? 0 : Math.sin(i / 61) * 0.21)
      timings.push(performance.now() - start)
      samples += frame
      peaks = Math.max(peaks, frame)
      if (frame >= 1024) hits++
      let bytes = 0
      for (const tile of g.terrain.chunks.values()) {
        const cache = tile.coarse
        if (cache)
          bytes +=
            cache.y.byteLength +
            cache.ink.byteLength +
            cache.ink.fines.byteLength
      }
      peakMemory = Math.max(peakMemory, bytes)
    }
    g.scatter.rebuildInstances = rebuild
    d.sampleTile = sample
    if (stitch) d.stitch = stitch
    const stats = (list) => {
      list.sort((a, b) => a - b)
      return [0.5, 0.95, 0.99].map(
        (f) => +list[Math.floor(list.length * f)].toFixed(2),
      )
    }
    return {
      end: logbook.at(-1).slice(0, 4),
      scenery,
      meshes,
      repairs,
      saved,
      missedRows,
      initialPending,
      matched: compareEdges(),
      samples,
      peaks,
      hits,
      peakMemory,
      horizonAtLaunch,
      lightUpdates: update.version - first,
      overBudget: timings.filter((ms) => ms > 1000 / 30).length,
      firstThree: stats(timings.slice(0, 90)),
      full: stats(timings),
    }
  }
}
