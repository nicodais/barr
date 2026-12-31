;() => {
  const g = game
  const stats = g.sceneryResponse.stats
  function driveAt(id) {
    // A heavy impact in the previous shot can trigger a five-second
    // tow. Let the normal recovery complete before setting up the next run.
    for (let i = 0; g.extreme.destroyed && i < 165; i++) drive(1)
    if (g.extreme.destroyed) throw Error('Did not recover after impact')
    const target = g.regionPois().find((p) => p.id === id)
    if (!target) throw Error('Wrong region ' + g.settings.region)
    // Cross the stakes, or hit the tower or trunk squarely. The
    // heightfield, prop coordinates and car remain live.
    const soft = id === 'cameltrack',
      z = target.z,
      x = target.x
    g.wear.repair()
    g.placeOnCourse(x, z - 17, 0, 0)
    drive(33)
    const before = stats.hits
    const start = g.curPos.z
    // Seed the prior sample too. Otherwise the harness's instantaneous
    // acceleration itself counts as a 29 m/s impact and masks the next hit.
    const entry = 29
    g.vehicle.body.setLinvel({ x: 0, y: 0, z: entry }, true)
    Object.assign(g.wear, { vx: 0, vy: 0, vz: entry })
    let far = -100,
      min = 200,
      taps = [],
      initial = null
    for (let i = 0; i < 37; i++) {
      const n = stats.hits
      drive(1, 0.08)
      const p = g.curPos,
        dist = p.z - z,
        v = g.vehicle.telemetry.speedKph
      if (stats.hits !== n) taps.push([+dist.toFixed(2), +v.toFixed(1)])
      if (dist < -9) initial = v
      if (dist > -8) min = Math.min(min, v)
      far = Math.max(far, dist)
    }
    const info = {
      id,
      before,
      start,
      initial,
      taps,
      min,
      far,
      end: g.vehicle.telemetry.speedKph,
      gapX: g.curPos.x - x,
      damage: 100 - g.wear.health,
    }
    const clearance = id === 'ghaf' ? 1.8 : 4
    if (
      !(initial > 55) ||
      (soft
        ? !(taps.length > 0 && far > 6 && min > 55)
        : !(far < -clearance && min < 20))
    )
      throw Error(JSON.stringify(info))
    return info
  }
  window.stage = (name) => driveAt(name)
}
