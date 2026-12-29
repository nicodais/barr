;() => {
  const g = game
  const stats = g.sceneryResponse.stats
  function driveAt(id) {
    const target = g.regionPois().find((p) => p.id === id)
    if (!target) throw Error('Wrong region ' + g.settings.region)
    // Follow the two rows of stakes across the track, or hit the tower
    // squarely. The heightfield, prop coordinates and car remain live.
    const soft = id === 'cameltrack',
      z = target.z,
      x = target.x
    g.placeOnCourse(x, z - 17, 0, 0)
    drive(33)
    const before = stats.hits
    const start = g.curPos.z
    g.vehicle.body.setLinvel({ x: 0, y: 0, z: 29 }, true)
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
    }
    if (
      soft ? !(taps.length > 0 && far > 6 && min > 55) : !(far < -4 && min < 20)
    )
      throw Error(JSON.stringify(info))
    return info
  }
  window.stage = (name) => driveAt(name)
}
