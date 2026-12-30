// Track the visible distance through cell changes during a Liwa descent.
// rally-study.py --mobile --mode 1 --region liwa --quality low
//   --script scripts/dune-drive-study.js --shots start,drop,runout,bowl
;() => {
  const g = game,
    terrain = g.terrain
  const counts = { start: 10, drop: 156, runout: 132, bowl: 180 }
  let prev
  window.stage = (name) => {
    light(0.741)
    let min = Infinity,
      max = 0,
      biggestDrop = 0,
      biggestGain = 0,
      rebuilds = 0
    for (let i = 0; i < counts[name]; i++) {
      drive(1, name === 'start' ? 0 : 1)
      const far = g.rig.fog.far
      if (!Number.isFinite(far)) throw Error('Invalid visibility')
      if (prev) {
        biggestDrop = Math.max(biggestDrop, prev - far)
        biggestGain = Math.max(biggestGain, far - prev)
      }
      min = Math.min(min, far)
      max = Math.max(max, far)
      if (terrain.distant.loading) rebuilds++
      prev = far
    }
    return {
      min,
      max,
      biggestDrop,
      biggestGain,
      rebuilds,
      pos: g.renderPos.toArray(),
    }
  }
}
