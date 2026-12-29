// Reuse one real running scene across viewport changes. Project all
// four body boxes rather than trusting a crop of the final screenshot.
;() => {
  const g = game,
    pack = g.sprint.pack
  const project = (node, dx, dy, dz) => {
    const c = g.chase.camera
    const v = g.forward.clone()
    let x = 1,
      y = 1,
      w = -1,
      h = -1
    for (let i = 0; i < 8; i++) {
      v.set(i & 1 ? dx : -dx, i & 2 ? dy : -dy, i & 4 ? dz : -dz)
        .applyQuaternion(node.quaternion)
        .add(node.position)
        .project(c)
      x = Math.min(x, v.x)
      y = Math.min(y, v.y)
      w = Math.max(w, v.x)
      h = Math.max(h, v.y)
    }
    return [x, y, w, h].map((v) => +v.toFixed(3))
  }
  const rect = (selector) => {
    const e = document.querySelector(selector)
    if (!e || !e.offsetWidth) return null
    const { left, right, top, bottom } = e.getBoundingClientRect()
    return [left, top, right, bottom].map(Math.round)
  }
  window.stage = async (name) => {
    const [size, phase] = name.split('-')
    await pack.ready
    if (!pack.racing) throw Error('Race unavailable')
    g.onResize()
    if (g.sprint.run.started) g.restartRun(true)
    await pack.ready
    light(0.771)
    drive(132)
    if (phase === 'go') drive(50, 0.86)
    if (phase === 'air') drive(128, 0.91)
    const c = g.chase.camera
    if (Math.abs(c.aspect - innerWidth / innerHeight) > 0.01)
      throw Error('Stale camera')
    const cars = [...pack.root.children.filter((n) => n.isGroup), g.view.root]
    const bounds = cars.map((n, i) =>
      project(n, 1.18, 1.18, i === 0 ? 2.66 : i === 2 ? 1.69 : 2.76),
    )
    const all = Math.max(...bounds.flat().map(Math.abs))
    const bad = []
    if (!phase && all > 1.007) bad.push('crop')
    const status = rect('.sprint-status')
    const marker = rect('.sprint-mark')
    if (!marker || !status) bad.push('missing')
    else if (
      status[3] > marker[1] &&
      status[2] > marker[0] &&
      status[0] < marker[2]
    )
      bad.push('overlap')
    if (status && (status[0] < 0 || status[2] > innerWidth))
      bad.push('overflow')
    const width = bounds[3][2] - bounds[3][0]
    if (width < 0.08) bad.push('too small')
    if (!Number.isFinite(all)) throw Error('Invalid projection')
    return { all, width: +width.toFixed(3), status, marker, bad }
  }
}
