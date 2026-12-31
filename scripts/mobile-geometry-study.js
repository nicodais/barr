// Use rally-study.py --mobile --cold --quality auto --mode 1 --region
// fossilrock --script scripts/mobile-geometry-study.js --shots road.
// Measure the real draw preparation independently from software rasterization.
;() => {
  const g = game,
    t = g.terrain,
    geo = t.surface.mesh.geometry
  window.stage = () => {
    const times = [],
      all = [],
      idx = geo.index
    let patch = 0,
      bytes = 0,
      peak = 0,
      calls = 0,
      draws = 0,
      removed = 0
    function inspect(scene, camera) {
      if (camera !== g.chase.camera) return
      const count = Math.min(geo.drawRange.count, idx.count)
      if (count < 0 || count % 3) throw Error('Contact patch index count')
      draws++
      patch += count / 3
      removed += t.coveredTriangles
      let frame = 0
      for (const range of idx.updateRanges) {
        frame += range.count * idx.array.BYTES_PER_ELEMENT
        calls++
      }
      peak = Math.max(peak, frame)
      bytes += frame
      idx.clearUpdateRanges()
      for (const { mesh } of t.chunks.values())
        mesh?.geometry.index?.clearUpdateRanges()
    }
    for (let i = 0; i < 900; i++) {
      const tick = performance.now()
      drive(
        1,
        1,
        i < 80 ? 0 : 0.26 * Math.sin((i - 80) * 0.041),
        0,
        i > 80 && i % 170 > 154 ? 0.63 : 0,
      )
      const start = performance.now()
      inspectFrame(inspect)
      const now = performance.now()
      times.push(now - start)
      all.push(now - tick)
    }
    if (draws !== times.length || !patch || !removed)
      throw Error('Missing terrain submissions: ' + draws)
    const stats = (numbers) => {
      const sorted = numbers.slice().sort((a, b) => a - b)
      return [
        numbers.reduce((a, b) => a + b),
        sorted[854],
        sorted[890],
        sorted[899],
        numbers.filter((x) => x > 33.33).length,
      ].map((x) => +x.toFixed(2))
    }
    return {
      draws,
      patch,
      bytes,
      peak,
      calls,
      removed,
      draw: stats(times),
      drive: stats(all),
      pose: logbook.at(-1),
    }
  }
}
