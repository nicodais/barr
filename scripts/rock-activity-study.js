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
    const field = g.terrain.rockActivity?.rocks
    const rocks =
      field?.map((rock) => ({
        get c() {
          return rock.collider
        },
        vertices: rock.points || rock.collider.vertices(),
      })) || []
    const installed = new Set(rocks.map(({ c }) => c))
    const other = []
    for (const c of g.landmarkColliders) {
      if (field) {
        if (!installed.has(c)) other.push(c)
        continue
      }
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
    const residents = () => rocks.filter(({ c }) => c)
    const initial = residents().length
    if (field && window.Desert.mobile && initial >= rocks.length / 2)
      throw Error('Built distant rock hulls at spawn')
    let checks = 0,
      peak = 0
    function check() {
      const { x, z } = g.curPos
      let count = 0
      for (const { c, vertices: v } of rocks) {
        if (c?.isEnabled()) {
          count++
          continue
        }
        for (let i = 0; i < v.length; i += 3)
          if ((x - v[i]) ** 2 + (z - v[i + 2]) ** 2 < 127 ** 2)
            throw Error('Disabled rock close to the car')
      }
      if (other.some((c) => !c?.isEnabled()))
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
    const target = rocks.find(({ c }) => !c?.isEnabled())
    const v = target.vertices
    g.placeOnCourse(v[0], v[2], 0, 0)
    check()
    if (!target.c?.isEnabled()) throw Error('Missed warp')
    g.placeOnCourse(x, z, 0, 0)
    check()
    for (let i = 0; i < 45; i++) {
      drive(9, 1, i < 6 ? 0.25 : 0)
      check()
    }
    previous = new Set(residents().map(({ c }) => c.handle))
    return {
      rocks: rocks.length,
      other: other.length,
      initial,
      after: previous.size,
      start,
      peak,
      checks,
    }
  }
}
