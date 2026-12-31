// Run a single stage from rally-study.py --cold on an unmodified release.
// Include landings, steering changes and a dry straight. Keep the index
// census outside the timing window, including the alpha-zero triangles.
;() => {
  const g = game
  const spray = g.sandSpray
  const sheet = spray.geometry
  const alpha = sheet.attributes.color.array
  const indices = sheet.index.array
  window.stage = () => {
    const raw = {}
    let index = 0
    function wrap(obj, key, tag = key) {
      const fn = obj[key]
      if (typeof fn !== 'function') throw Error('Missing ' + tag)
      raw[tag] = new Float64Array(900)
      obj[key] = function (...args) {
        const start = performance.now()
        const value = fn.apply(this, args)
        raw[tag][index] += performance.now() - start
        return value
      }
    }
    wrap(g.world, 'step', 'physics')
    wrap(g.terrain, 'update', 'terrain')
    wrap(g.rig, 'update', 'light')
    wrap(g.wear, 'update', 'damage')
    wrap(g.carContacts, 'after', 'car')
    wrap(g.extremeCollisions, 'sync', 'proxies')
    wrap(Desert, 'ruts')
    wrap(g.sandSpray, 'update', 'spray')
    wrap(Desert, 'field')
    // Check actual buffer versions outside the per-frame timing window.
    // Reusing a visible batch must not resubmit any of its instance data.
    const cover = g.rig.scene
      .getObjectByName('Desert fieldwork')
      .children.filter((m) => m.isInstancedMesh)
    if (!cover.length) throw Error('Missing ground cover')
    const versions = cover.map((m) => m.instanceMatrix.version)
    let uploads = 0,
      reused = 0
    const total = (raw.drive = new Float64Array(900))
    let landed = 0,
      strikes = 0,
      drawn = 0,
      transparent = 0,
      air = 0,
      live = 0,
      turns = 0
    let reserve = 0,
      restores = 0
    let rolling = false
    for (; index < total.length; index++) {
      const i = index
      const braking = i > 80 && i % 170 > 154
      const start = performance.now()
      drive(
        1,
        1,
        i < 80 ? 0 : 0.26 * Math.sin((i - 80) * 0.041),
        0,
        braking ? 0.63 : 0,
      )
      total[i] = performance.now() - start
      let changed = false
      for (let j = 0; j < cover.length; j++) {
        const batch = cover[j]
        if (batch.instanceMatrix.version !== versions[j]) {
          changed = true
          versions[j] = batch.instanceMatrix.version
          uploads += batch.count * (16 + 3) * 4
        }
      }
      if (!changed) reused++
      const t = g.vehicle.telemetry
      if (g.extreme.destroyed && !rolling) restores++
      rolling = g.extreme.destroyed
      if (t.airborne) air++
      else {
        if (air > 3) landed++
        air = 0
      }
      if (g.wear.crash) strikes++
      if (Math.abs(t.slipAngle) > 0.18) turns++
      if (!spray.mesh.visible) continue
      live++
      const n = sheet.drawRange.count
      drawn += n / 3
      reserve += sheet.index.updateRanges[0]?.count || 0
      for (let j = 0; j < n; j += 3)
        if (
          !alpha[indices[j] * 4 + 3] &&
          !alpha[indices[j + 1] * 4 + 3] &&
          !alpha[indices[j + 2] * 4 + 3]
        )
          transparent++
    }
    if (!live || !drawn || !landed)
      throw Error('Drive did not exercise tyre spray and landings')
    const stats = {}
    const round = (x) => Math.round(100 * x) / 100
    for (const [tag, cost] of Object.entries(raw)) {
      const sorted = cost.slice().sort()
      stats[tag] = [
        sorted[854],
        sorted[890],
        sorted.at(-1),
        sorted.reduce((a, b) => a + b),
        sorted.filter((v) => v > 1000 / 30).length,
      ].map(round)
    }
    const slow = []
    for (let i = 0; i < total.length; i++) {
      if (total[i] <= 1000 / 30) continue
      let top = 'physics'
      for (const key of Object.keys(raw))
        if (key !== 'drive' && raw[key][i] > raw[top][i]) top = key
      slow.push([i, round(total[i]), top, round(raw[top][i])])
    }
    return {
      live,
      landed,
      turns,
      strikes,
      restores,
      drawn,
      transparent,
      reserve,
      stats,
      reused,
      uploads,
      slow,
    }
  }
}
