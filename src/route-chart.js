// Paused course notes. Cache a 5 m sampling of the actual gate centreline.
// A marker follows the driver's projection onto the active leg so that a
// wide turn can't move the profile marker past a missed gate.
const clamp = (v, hi) => Math.min(hi, Math.max(0, v))
const fix = (v) => Number(v.toFixed(2))
const segment = (x, y) => fix(x) + ',' + fix(y)
export function survey(course, ground) {
  const heights = []
  const points = [{ x: course.x, z: course.z, length: 0 }, ...course.gates]
  for (let j = 1; j < points.length; j++) {
    const p = points[j - 1],
      q = points[j]
    const steps = Math.ceil(q.d / 5)
    for (let i = 0; i <= steps; i++) {
      if (i === 0 && j !== 1) continue
      const u = i / steps
      const x = p.x + (q.x - p.x) * u,
        z = p.z + (q.z - p.z) * u
      heights.push({ d: p.length + u * q.d, y: ground(x, z) })
    }
  }
  const low = Math.min(...heights.map((p) => p.y))
  const high = Math.max(...heights.map((p) => p.y))
  const left = Math.min(...points.map((p) => p.x)),
    right = Math.max(...points.map((p) => p.x))
  const top = Math.max(...points.map((p) => p.z)),
    bottom = Math.min(...points.map((p) => p.z))
  const scale = 84 / Math.max(right - left, top - bottom, 1)
  const mapX = (x) => 52 - (x - (left + right) * 0.5) * scale
  const mapZ = (z) => 50 - (z - (top + bottom) * 0.5) * scale
  const pct = (d) => (d / course.length) * 185 + 115
  const alt = (y) => 87 - ((y - low) * 51) / Math.max(6, high - low)
  const path = points.map((p) => segment(mapX(p.x), mapZ(p.z))).join(' ')
  const hill = heights.map((p) => segment(pct(p.d), alt(p.y))).join(' ')
  return { points, heights, low, high, mapX, mapZ, pct, alt, path, hill }
}
export function onLeg(q, x, z) {
  const offset = clamp((x - q.px) * q.dx + (z - q.pz) * q.dz, q.d)
  return q.length - q.d + offset
}
export function courseNotes(g, tr) {
  const panel = document.createElement('div')
  panel.className = 'course-notes'
  panel.dir = 'ltr'
  panel.hidden = true
  const profiles = new Map()
  let previous = ''
  function paint(run) {
    panel.hidden = !run || run.done
    if (panel.hidden) return
    const course = run.course,
      q = run.target
    const { x, z } = g.curPos
    const key = [
      course.id,
      run.index,
      Math.round(x * 2),
      Math.round(z * 2),
    ].join('/')
    if (key === previous) return
    previous = key
    if (!profiles.has(course))
      profiles.set(
        course,
        survey(course, (x, z) => g.groundAt(x, z)),
      )
    const { points, high, low, mapX, mapZ, pct, path, hill } =
      profiles.get(course)
    const progress = pct(onLeg(q, x, z))
    const position = segment(
      Math.max(5, Math.min(98, mapX(x))),
      Math.max(5, Math.min(95, mapZ(z))),
    )
    const lit = points
      .slice(0, run.index + 1)
      .map((p) => segment(mapX(p.x), mapZ(p.z)))
      .join(' ')
    const span = Math.round(high - low)
    const label = tr('Height range', 'فرق الارتفاع')
    const index = run.index + 1 + '/10'
    const detail = tr('Gate', 'البوابة') + ' ' + index
    panel.setAttribute('aria-label', detail + ' · ' + label + ' ' + span + ' m')
    panel.setAttribute('role', 'img')
    const gates = course.gates
      .map((p, i) => {
        const at = i === run.index
        return (
          '<circle cx="' +
          fix(mapX(p.x)) +
          '" cy="' +
          fix(mapZ(p.z)) +
          '" r="' +
          (at ? 4 : 2.25) +
          '" fill="' +
          (at ? '#fff4ce' : i < run.index ? '#ff692e' : '#917f73') +
          '"/>' +
          '<path d="M' +
          fix(pct(p.length)) +
          ' 33v58" stroke="' +
          (at ? '#ffe0b3' : '#ffffff2d') +
          '" stroke-dasharray="2 3"/>'
        )
      })
      .join('')
    panel.innerHTML = `<svg viewBox="0 0 310 100" aria-hidden="true" fill="none">
    <polyline points="${path}" stroke="#977566" stroke-width="1.6"/>
    <polyline points="${lit}" stroke="#ff692e" stroke-width="2.1"/>
    <path d="M106 9v82" stroke="#fff2"/>
    <path d="M115 91 L${hill} L300 91 Z" fill="#bc71363b"/>
    <polyline points="${hill}" stroke="#eda568" stroke-width="1.3"/>
    ${gates}
    <circle cx="0" cy="0" r="4.25" fill="#fd5113" stroke="#fff" stroke-width="1.4" transform="translate(${position})"/>
    <path d="M${fix(progress)} 33V91" stroke="#ff692e" stroke-width="2"/>
    <circle cx="${fix(progress)}" cy="33" r="2.7" fill="#ff692e"/>
    </svg>`
    for (const [name, value] of [
      [tr('Gate', 'البوابة'), index],
      [label + ' ·', span + ' m'],
    ]) {
      // Keep the outer anchors fixed to the chart. Each caption can change
      // direction without moving to the opposite side of the profile.
      const node = document.createElement('small')
      const caption = document.createElement('bdi')
      caption.dir = 'auto'
      const metric = document.createElement('bdi')
      metric.dir = 'ltr'
      metric.textContent = value
      const text = document.createElement('span')
      text.textContent = name + ' '
      caption.append(text, metric)
      node.append(caption)
      panel.append(node)
    }
  }
  return { panel, paint }
}
