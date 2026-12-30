// rally-study.py --mobile --mode 3 --region fossilrock
//   --script scripts/rock-activity-study.js
//   --shots fossilrock,liwa,badayer,lahbab,fossilrock
// Use the live world so the region reset, field rebuild, suspension queries
// and all the individual convex hull transforms are exercised together.
;() => {
  const g = game
  const seen = new Map()
  let previous = new Set()
  window.stage = async (region) => {
    const changing = region !== g.settings.region
    if (changing) await g.changeRegion(region, true)
    drive(4)
    const rocks = []
    const other = []
    for (const c of g.landmarkColliders) {
      const p = c.translation()
      if (p.x || p.y || p.z || c.shapeType() !== 9) other.push(c)
      else rocks.push({ c, vertices: c.vertices() })
    }
    if (rocks.length < 40 || !other.length) throw Error('Missing field')
    if (seen.has(region) && seen.get(region) !== rocks.length)
      throw Error('Changed hull count on reentry')
    seen.set(region, rocks.length)
    // Streamed gravel can also have world-space vertices. Check the actual
    // handles from the old region instead of counting those extra shapes.
    if (changing)
      g.world.forEachCollider((c) => {
        if (previous.has(c.handle)) throw Error('Stale world-space hull')
      })
    previous = new Set(rocks.map(({ c }) => c.handle))
    let checks = 0,
      peak = 0
    function check() {
      const { x, z } = g.curPos
      let count = 0
      for (const { c, vertices: v } of rocks) {
        if (c.isEnabled()) {
          count++
          continue
        }
        for (let i = 0; i < v.length; i += 3)
          if ((x - v[i]) ** 2 + (z - v[i + 2]) ** 2 < 127 ** 2)
            throw Error('Disabled rock close to the car')
      }
      if (other.some((c) => !c.isEnabled()))
        throw Error('Disabled a point of interest')
      if (count >= rocks.length / 2) throw Error('Excessive active hulls')
      checks++
      peak = Math.max(peak, count)
      return count
    }
    const start = check()
    const { x, z } = g.curPos
    // Move above a real, initially disabled hull. Check immediately after
    // syncTransforms, before drawing and before Rapier has another tick.
    const target = rocks.find(({ c }) => !c.isEnabled())
    const v = target.vertices
    g.placeOnCourse(v[0], v[2], 0, 0)
    check()
    if (!target.c.isEnabled()) throw Error('Missed warp')
    g.placeOnCourse(x, z, 0, 0)
    check()
    for (let i = 0; i < 45; i++) {
      drive(9, 1, i < 6 ? 0.25 : 0)
      check()
    }
    return { rocks: rocks.length, other: other.length, start, peak, checks }
  }
}
