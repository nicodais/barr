// rally-study.py --mode 3 --region lahbab --mobile --car wagon
//   --script scripts/ridge-study.js --shots foot,approach,rise,shoulder,flags,descent
// Start from a fixed point on the windward apron. Use normal throttle and
// suspension all the way up, without guiding the vehicle back on line.
;() => {
  const g = game
  const bearing = (70 * Math.PI) / 180
  const ca = Math.cos(bearing),
    sa = Math.sin(bearing)
  const summit = (x, z) => -(x - 200) * sa + (z - 260) * ca
  let start, high, crossed, lift, maxRoll
  window.stage = (name) => {
    if (name === 'foot') {
      light(0.764)
      g.placeOnCourse(200 + 295 * sa, 260 - 295 * ca, -bearing, 0)
      drive(36)
      start = high = g.curPos.y
      lift = maxRoll = crossed = 0
    } else {
      const step = { approach: 6, rise: 12, shoulder: 7, flags: 4, descent: 6 }
      const k = logbook.length
      drive(step[name] * 30, 1)
      for (let i = k; i < logbook.length; i++) {
        const [x, y, z, , , wheels, roll] = logbook[i]
        high = Math.max(high, y)
        maxRoll = Math.max(maxRoll, Math.abs(roll))
        if (!wheels) lift++
        if (!crossed && summit(x, z) > 0) crossed = (i - 35) / 30
      }
    }
    const q = summit(g.curPos.x, g.curPos.z)
    if (
      name === 'descent' &&
      !(crossed > 0 && q > 50 && high - start > 114 && maxRoll < 0.9)
    )
      throw Error('The wagon failed to clear the flagged ridge on throttle')
    return { q, climb: high - start, crossed, lift, maxRoll }
  }
}
