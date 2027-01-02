// rally-study.py --mode 3 --mobile --cold --script scripts/scatter-study.js --shots cells
// Sample the same ground on each build independently of the launch queue.
// Compare trajectory.json for exact layout, species, rotation and footing.
;() => {
  window.stage = () => {
    const totals = {}
    const disc = game.scatter
    const origin = [game.curPos, ...game.regionPois()]
    let cells = 0
    for (const point of origin) {
      const a = Math.floor(point.x / 10),
        b = Math.floor(point.z / 10)
      if (!Number.isFinite(a + b)) throw Error('Missing point')
      for (let x = a - 12; x <= a + 12; x++)
        for (let z = b - 12; z <= b + 12; z++) {
          const parts = disc.buildCell(x, z)
          cells++
          for (const p of parts) {
            if (!Number.isFinite(p.x + p.y + p.z + p.scale + p.rotation))
              throw Error('Invalid part')
            totals[p.species] = (totals[p.species] || 0) + 1
            logbook.push([x, z, p.species, p.x, p.y, p.z, p.rotation, p.scale])
          }
        }
    }
    if (!logbook.length) throw Error('No ground cover')
    return { cells, places: origin.length, parts: logbook.length, totals }
  }
}
