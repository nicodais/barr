// rally-study.py --mobile --mode 3 --region liwa --script scripts/world-study.js
//   --shots liwa,badayer,lahbab,fossilrock,return --render-on liwa,fossilrock --hud
;() => {
  const g = game
  const assert = (ok, msg) => {
    if (!ok) throw Error(msg)
  }
  const extent = () => Math.max(Math.abs(g.curPos.x), Math.abs(g.curPos.z))
  window.stage = async (name) => {
    if (name === 'return') {
      g.placeOnCourse(1803, -1720, 0, 0)
      drive(1)
      const { x, z } = g.curPos
      assert(
        g.boundary.returning &&
          Math.abs(x - 1580) < 1 &&
          Math.abs(z + 1580) < 1,
        'Corner warp ' + [x, z],
      )
      drive(36)
      assert(
        g.boundary.fade === 0 && !g.boundary.returning,
        'Stuck behind fade',
      )
      drive(100, 1)
      assert(
        extent() < 1670 && g.vehicle.telemetry.wheelsOnGround >= 1,
        'Missing ground on return',
      )
      return { x, z, p: logbook.at(-1) }
    }
    if (name === 'sampling') {
      // Contrast the same ground queries with and without the ridge layer.
      // No frame, physics step or cache write while the layer is bypassed.
      const field = g.desertField
      const { x, z } = field.peaks[0]
      const base = (x, z, floor) => floor
      const ridge = field.height
      const cx = Math.floor(x / 128),
        cz = Math.floor(z / 128)
      const sample = (height) => {
        field.height = height
        let total = 0
        const t = performance.now()
        for (let i = cx - 1; i <= cx + 1; i++)
          for (let j = cz - 1; j <= cz + 1; j++)
            for (let u = 0; u <= 128; u += 2)
              for (let v = 0; v <= 128; v += 2)
                total += g.groundAt(i * 128 + u, j * 128 + v)
        return { total, ms: +((performance.now() - t) / 9).toFixed(3) }
      }
      try {
        const before = sample(base)
        const after = sample(ridge)
        assert(after.total > before.total, 'No ridge layer sampled')
        const trials = []
        for (const k of [0, 1, 1, 0, 0, 1]) {
          const t = sample(k ? ridge : base)
          assert(t.total === (k ? after : before).total, 'Unstable sampling')
          trials.push(t.ms)
        }
        return { region: g.settings.region, order: 'ABBAAB', tiles: 9, trials }
      } finally {
        field.height = ridge
      }
    }
    if (name === 'summit') {
      const { x, z } = g.desertField.peaks[0]
      g.placeOnCourse(x, z, Math.atan2(-x, -z), 0)
      drive(42)
      assert(g.vehicle.telemetry.wheelsOnGround >= 2, 'Floating at summit')
      return { position: logbook.at(-1) }
    }
    const survey = name.startsWith('scan-')
    if (survey) name = name.slice(5)
    if (g.settings.region !== name) {
      await g.changeRegion(name, true)
      g.restartRun(g.settings.duneBash)
      // Construct this region's scenery at spawn before moving the driver.
      inspectFrame(() => {})
    }
    const terrain = g.terrain
    assert(g.desertField?.peaks.length === 8, 'Missing field in ' + name)
    if (survey) {
      // Stress tile eviction in both axes. Revisit the first crest after
      // driving on the other seven and compare the rebuilt collider.
      const peaks = g.desertField.peaks
      let first,
        maxTiles = 0,
        error = 0,
        wheels = 4
      const altitudes = []
      for (const p of [...peaks, peaks[0]]) {
        const { x, z } = p
        const y = g.groundAt(x, z)
        assert(y > 70 && Number.isFinite(y), 'Missing summit ' + [x, z, y])
        altitudes.push(Math.round(y))
        g.placeOnCourse(x, z, Math.atan2(-x, -z), 0)
        drive(39)
        const tyreCount = g.vehicle.telemetry.wheelsOnGround
        wheels = Math.min(wheels, tyreCount)
        assert(tyreCount >= 2, 'Floating after warp ' + [x, z, tyreCount])
        const sim = terrain.rapier
        g.world.queryPipeline.update(g.world.colliders)
        const hit = g.world.castRay(
          new sim.Ray({ x, y: y + 80, z }, { x: 0, y: -1, z: 0 }),
          120,
          true,
          0,
          undefined,
          undefined,
          undefined,
          (c) => c.shapeType() === sim.ShapeType.HeightField,
        )
        assert(hit, 'Missing ground at ' + [x, z])
        error = Math.max(error, Math.abs(hit.timeOfImpact - 80))
        if (p === peaks[0]) {
          first ??= hit.timeOfImpact
          assert(first === hit.timeOfImpact, 'Height changed after eviction')
        }
        maxTiles = Math.max(maxTiles, terrain.chunks.size)
      }
      assert(error < 0.08, 'Summit alignment ' + error)
      assert(
        maxTiles <=
          (2 * Math.ceil(terrain.profile.viewDistance / 128) + 1) ** 2,
        'Streaming ring grew',
      )
      return { name, altitudes, maxTiles, error, wheels }
    }
    const peak = g.desertField.peaks[0]
    const x = peak.x
    // Cross the previous limit and continue accelerating into new tiles.
    g.placeOnCourse(x, 828, 0, 0)
    drive(18)
    g.vehicle.body.setLinvel({ x: 0, y: 0, z: 27 }, true)
    const begin = logbook.length
    const heights = Desert.heights
    let missed = 0,
      count = 0,
      maxTiles = 0
    Desert.heights = function (tile, ...args) {
      count++
      if (!tile.heights) missed += 65 - (tile.progress || 0)
      return heights(tile, ...args)
    }
    try {
      for (let i = 0; i < 192; i++) {
        drive(1, 1)
        assert(
          !g.boundary.returning && g.boundary.fade === 0,
          'Faded on old seam',
        )
        maxTiles = Math.max(maxTiles, terrain.chunks.size)
      }
    } finally {
      Desert.heights = heights
    }
    const route = logbook.slice(begin)
    const last = route.at(-1)
    const grounded = route.filter((d) => d[2] > 900 && d[5] > 1).length
    const far = Math.max(...route.map((d) => d[2]))
    assert(
      far > 925 && grounded > 6,
      'Old seam ' + JSON.stringify({ last, grounded, far }),
    )
    assert(
      maxTiles <= (2 * Math.ceil(terrain.profile.viewDistance / 128) + 1) ** 2,
      'Grew streaming ring',
    )
    // Probe the rendered slope away from the chassis using real Rapier rays.
    g.placeOnCourse(x, peak.z - 66, 0, 0)
    drive(44, 0.6)
    g.world.queryPipeline.update(g.world.colliders)
    let error = 0,
      obstacles = 0
    for (const dx of [-26, -8, 8, 26]) {
      for (const dz of [-42, 0, 48]) {
        const y = g.groundAt(x + dx, peak.z + dz)
        const ray = new terrain.rapier.Ray(
          { x: x + dx, y: y + 60, z: peak.z + dz },
          { x: 0, y: -1, z: 0 },
        )
        // Rock hulls intentionally sit above the sand. Probe the underlying
        // Rapier heightfield even when the first contact is a boulder.
        const ground = (c) =>
          c.shapeType() === terrain.rapier.ShapeType.HeightField
        let hit = g.world.castRay(ray, 120, true)
        if (hit && !ground(hit.collider)) {
          obstacles++
          hit = g.world.castRay(
            ray,
            120,
            true,
            0,
            undefined,
            undefined,
            undefined,
            ground,
          )
        }
        assert(hit && ground(hit.collider), 'No ground ' + [dx, dz])
        error = Math.max(error, Math.abs(60 - hit.timeOfImpact))
      }
    }
    assert(error < 0.08, 'Lost height alignment ' + error)
    assert(g.groundAt(x, peak.z) > 75, 'No ridge')
    return {
      name,
      peak,
      far,
      grounded,
      count,
      missed,
      error,
      obstacles,
      maxTiles,
      view: terrain.profile.viewDistance,
      marks: terrain.surface.marks.size,
    }
  }
}
