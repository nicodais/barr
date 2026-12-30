// rally-study.py --cold --mobile --mode 1 --region liwa --script scripts/stream-study.js --shots cycle
// Measure the driving path without GPU presentation. The coarse clock case
// reproduces a phone that often exhausts the speculative budget in one row.
;() => {
  const g = game,
    t = g.terrain,
    d = Desert
  const round = (x) => Math.round(x * 100) / 100
  window.stage = (name) => {
    const hz = name === 'coarse' ? 24 : 30
    g.timeOfDay.autoAdvance = name !== 'fixed'
    const atlas = t.sand.uReliefMap.value
    let stamp = 0,
      late = 0,
      missed = 0,
      worst = 0,
      next = 0
    const clock = { now: () => stamp++ }
    const prep = d.approach
    if (name === 'coarse')
      d.approach = (terrain, x, z, ground, colour) =>
        prep(terrain, x, z, ground, colour, clock)
    const create = t.createCollider
    t.createCollider = function (tile) {
      next++
      if (!tile.heights) {
        const rows = 65 - (tile.progress || 0)
        late += rows
        missed++
        worst = Math.max(rows, worst)
      }
      return create.call(this, tile)
    }
    const light = [],
      cpu = [],
      map = [],
      builds = [],
      finishes = []
    const wrap = (obj, key, slot) => {
      const fn = obj[key]
      obj[key] = function (...args) {
        const start = performance.now()
        const v = fn.apply(this, args)
        slot.push(performance.now() - start)
        return v
      }
    }
    wrap(g.rig, 'update', light)
    wrap(g.minimap, 'update', map)
    wrap(t, 'update', builds)
    let peak = 0,
      moved = 0,
      frames = 0,
      previous = g.curPos.clone()
    const initial = atlas.version
    const opening = t.pending.length
    for (let i = 0; i < hz * 30; i++) {
      const version = atlas.version
      const start = performance.now()
      drive(
        1,
        1,
        i < (140 * hz) / 30 ? 0 : Math.sin((i * 30) / hz / 61) * 0.21,
        0,
        0,
        hz,
      )
      cpu.push(performance.now() - start)
      if (version !== atlas.version) finishes.push(i)
      frames++
      moved += previous.distanceTo(g.curPos)
      previous.copy(g.curPos)
      let bytes = 0
      for (const c of t.chunks.values()) {
        const tint = c.tint || c.dye
        bytes += (c.heights || c.survey)?.byteLength || 0
        bytes += tint ? tint.byteLength + tint.fines.byteLength : 0
        if (c.coarse)
          bytes +=
            c.coarse.y.byteLength +
            c.coarse.ink.byteLength +
            c.coarse.ink.fines.byteLength
      }
      peak = Math.max(peak, bytes)
    }
    const stats = (a) => {
      const sorted = a.slice().sort((e, f) => e - f)
      return [
        a[0],
        ...[0.95, 0.99, 1].map((q) => sorted[Math.ceil(q * a.length) - 1]),
        a.reduce((v, n) => v + n, 0),
        a.filter((ms) => ms > 1000 / 30).length,
      ].map(round)
    }
    if (moved < 400 || !next || g.extreme.destroyed)
      throw Error('Incomplete drive ' + moved)
    return {
      hz,
      frames,
      opening,
      meters: round(moved),
      end: logbook.at(-1).slice(0, 4),
      next,
      missed,
      late,
      worst,
      peak,
      uploads: atlas.version - initial,
      firstLight: finishes.slice(0, 8),
      first3: stats(cpu.slice(0, 3 * hz)),
      cpu: stats(cpu),
      light: stats(light),
      map: stats(map),
      terrain: stats(builds),
    }
  }
}
