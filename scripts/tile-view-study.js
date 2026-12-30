// Launch with rally-study.py --mobile --script scripts/tile-view-study.js
// --shots start,pace,climb,slide,side,back,above,exit,report --capture.
// Each row counts real terrain draws from the PREVIOUS pose. Preserve
// renderer callbacks and leave out sky, skirts on the outer ring and props.
;() => {
  const g = game,
    t = g.terrain,
    c = g.chase.camera
  const seen = new WeakSet(),
    totals = []
  let calls = 0,
    tris = 0,
    full = 0,
    pose
  let prev = ''
  function watch() {
    for (const tile of t.chunks.values()) {
      const m = tile.mesh
      if (!m || seen.has(m)) continue
      seen.add(m)
      const orig = m.onBeforeRender
      m.onBeforeRender = function (renderer, scene, camera, geometry, ...rest) {
        if (camera === c) {
          const max = geometry.index.count
          const n = Math.min(max, geometry.drawRange.count)
          if (n % 3 || n < 0 || geometry.drawRange.start + n > max)
            throw Error('Invalid tile indices')
          calls++
          tris += n / 3
          full += max / 3
        }
        orig.call(this, renderer, scene, camera, geometry, ...rest)
      }
    }
  }
  window.stage = (name) => {
    if (prev) {
      if (!calls || !tris) throw Error('No terrain submission in ' + prev)
      totals.push([prev, calls, tris, full])
    }
    const stats = [prev, calls, tris, full]
    calls = tris = full = 0
    prev = name
    if (pose) {
      restoreCamera()
      pose = false
    }
    if (name === 'pace') drive(53, 0.96)
    if (name === 'climb') drive(86, 0.96, 0.02)
    if (name === 'slide') drive(24, 0.88, 0.77, 0, 0.62)
    if (name === 'side') {
      window.pose(-7.1, 1.1, -4.7, 0.55, -0.1, -0.09, 54)
      pose = true
    }
    if (name === 'back') {
      window.pose(0, 2.3, 9, 0.75, -0.4, 0.1, 65)
      pose = true
    }
    if (name === 'above') {
      window.pose(1, 68, 4, 0, 0, 0, 75)
      pose = true
    }
    if (name === 'exit') drive(115, 1, -0.12)
    if (name === 'report')
      return {
        total: totals.reduce((a, v) => a + v[2], 0),
        full: totals.reduce((a, v) => a + v[3], 0),
        totals,
      }
    watch()
    return stats
  }
}
