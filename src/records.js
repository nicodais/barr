// Keep desert records separate from timed event results and ghost data.
export function readRecords(region) {
  const values = { jump: 0, drift: 0, speed: 0 }
  try {
    const saved = JSON.parse(localStorage.getItem('shamal.bests.' + region))
    for (const key of Object.keys(values)) {
      if (Number.isFinite(saved?.[key]) && saved[key] > 0)
        values[key] = saved[key]
    }
  } catch {}
  return values
}

export function personalBests(g, places, tr) {
  const panel = document.createElement('section')
  panel.className = 'bests'
  panel.hidden = true
  const heading = document.createElement('div')
  heading.className = 'menu-label'
  panel.append(heading)
  const labels = [
    tr('Jump', 'قفزة'),
    tr('Drift', 'انزلاق'),
    tr('Top speed', 'السرعة القصوى'),
  ]
  const cells = labels.map((label) => {
    const item = document.createElement('div')
    const value = document.createElement('strong')
    item.append(value, document.createTextNode(label))
    panel.append(item)
    return value
  })
  g.menu.element.querySelector('.view-select').before(panel)
  let region = '',
    current,
    dirty = false,
    remaining = 0
  function flush() {
    if (!dirty) return
    try {
      localStorage.setItem('shamal.bests.' + region, JSON.stringify(current))
    } catch {}
    dirty = false
  }
  window.addEventListener('pagehide', flush)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flush()
  })
  const sync = g.menu.sync.bind(g.menu)
  g.menu.sync = () => {
    sync()
    flush()
    const key = g.settings.region,
      p = places[key]
    panel.hidden = !!g.karak || !!g.lap || !g.settings.duneBash || !p
    if (panel.hidden) return
    const record = region === key ? current : readRecords(key)
    heading.textContent = tr(
      p[0] + '   /   Personal bests',
      p[1] + '   /   أفضل النتائج',
    )
    cells.forEach((el, i) => {
      const v = record[['jump', 'drift', 'speed'][i]]
      el.textContent =
        v > 0 ? (i === 2 ? Math.round(v) + ' km/h' : v.toFixed(1) + ' m') : '—'
    })
  }
  return (dt) => {
    const key = g.settings.region
    if (g.karak || g.lap || !g.settings.duneBash || !places[key]) {
      flush()
      region = ''
      return
    }
    if (key !== region) {
      flush()
      region = key
      current = readRecords(key)
    }
    const stats = g.stats,
      tele = g.vehicle.telemetry
    // The base tracker measures horizontal flight and completed drifts at
    // physics rate. Its live "New best" badge compares against these too.
    stats.jumpBest = Math.max(stats.jumpBest, current.jump)
    stats.driftBest = Math.max(stats.driftBest, current.drift)
    const speed =
      !tele.rolledOver && tele.wheelsOnGround >= 2 && tele.forwardSpeed > 0
        ? Math.round(tele.speedKph)
        : 0
    if (
      stats.jumpBest > current.jump ||
      stats.driftBest > current.drift ||
      speed > current.speed
    ) {
      current.jump = stats.jumpBest
      current.drift = stats.driftBest
      current.speed = Math.max(speed, current.speed)
      if (!dirty) remaining = 1.5
      dirty = true
    }
    if (dirty && (remaining -= dt) <= 0) flush()
  }
}
