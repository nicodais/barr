// rally-study.py --cold --mobile --mode 1 --script scripts/opening-study.js --shots opening
// Compare with --root <previous dist>. This measures the first 900
// simulation frames, not GPU throughput. It doesn't submit a draw.
;() => {
  const g = game,
    d = Desert
  window.stage = () => {
    let samples = 0,
      peaks = 0,
      frame = 0,
      hits = 0,
      peakMemory = 0
    const sample = d.sampleTile
    const update = g.terrain.sand.uReliefMap.value
    const first = update.version
    let horizonAtLaunch = 0
    g.terrain.distant.sample(() => horizonAtLaunch++)
    d.sampleTile = (tile, n, x, z, y, ink, height, paint, both) => {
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
    d.sampleTile = sample
    const stats = (list) => {
      list.sort((a, b) => a - b)
      return [0.5, 0.95, 0.99].map(
        (f) => +list[Math.floor(list.length * f)].toFixed(2),
      )
    }
    return {
      end: logbook.at(-1).slice(0, 4),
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
