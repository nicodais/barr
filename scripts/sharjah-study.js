// rally-study.py --mobile --mode 3 --region fossilrock --capture
// --script scripts/sharjah-study.js --shots village,street,doors,stone,profile,fort,gate
;() => {
  const g = game,
    c = g.chase.camera
  const pois = g.regionPois()
  if (pois.length !== 12)
    throw Error('Missing Sharjah locations ' + pois.length)
  const views = {
    village: ['almadam', -14, 10, 25, 0, 1, 0],
    street: ['almadam', 1, 2.23, 18, -2, 1.83, 1],
    doors: ['almadam', 1, 1.9, 8, -8, 1.82, 7],
    stone: ['camelrock', -12, 4, 35, 0, 5, 0],
    profile: ['camelrock', 17, 6, -35, 0, 5, 0],
    fort: ['watchtower', -18, 10, 24, 0, 2, 0],
    gate: ['watchtower', 1, 2.35, 19, 0, 2.2, 0],
    approach: ['almadam', 0, 0, 0, 0, 0, 0],
    shoulder: ['almadam', 0, 0, 0, 0, 0, 0],
    ridge: ['camelrock', 0, 0, 0, 0, 0, 0],
    passage: ['watchtower', 0, 0, 0, 0, 0, 0],
  }
  light(0.703)
  window.stage = (name) => {
    const [id, dx, dy, dz, u, h, w] = views[name]
    const p = pois.find((o) => o.id === id)
    const obj = g.worldProps.children
      .flatMap((o) => o.children)
      .find((o) => o.name === id)
    if (!obj?.userData.sunShapes?.length)
      throw Error('Missing shadow props ' + id)
    const x = p.x,
      z = p.z,
      y = g.groundAt(x, z)
    if (
      id === 'almadam' &&
      Math.abs(g.groundAt(x - 6, z + 8) - y - 1.63) > 0.002
    )
      throw Error('Sand and village ground disagree')
    g.placeOnCourse(x, z - (id === 'camelrock' ? 19 : 17), 0, 0)
    drive(32)
    if (!g.progress.discovered.has(id) || g.activePoi !== id)
      throw Error('Unrecorded ' + id + ' ' + g.activePoi)
    const saved = JSON.parse(localStorage.getItem('dune.progress.v1'))
    if (!saved.discovered.includes(id)) throw Error('Missing save ' + id)
    const title = g.poiCard.title.textContent
    if (
      document.documentElement.lang === 'ar'
        ? !/[\u0600-\u06ff]/.test(title)
        : title !== p.info.title
    )
      throw Error('Unexpected card ' + title)
    if (dy) {
      c.position.set(
        x + dx,
        Math.max(y + dy, g.groundAt(x + dx, z + dz) + 1.45),
        z + dz,
      )
      c.lookAt(x + u, y + h, z + w)
      c.fov = 50
      c.updateProjectionMatrix()
      c.updateMatrixWorld()
    } else if (name === 'shoulder') {
      // Cross an actual drift before returning to the flat centre of
      // the lane. This measures the fixed-step car, not a camera roll.
      g.placeOnCourse(x - 3.72, z + 3.8, 0, 0)
      drive(40)
      const first = g.terrain.surface.marks.size
      let roll = 0,
        marks = 0
      const trace = []
      for (let i = 0; i < 180 && g.curPos.z < z + 12; i++) {
        drive(1, 0.49)
        if (i % 15 === 9)
          trace.push(
            [g.curPos.x - x, g.curPos.z - z, g.vehicle.telemetry.speedKph].map(
              (v) => +v.toFixed(2),
            ),
          )
        roll = Math.max(roll, Math.abs(g.vehicle.telemetry.rollAngle))
        marks = Math.max(marks, g.terrain.surface.marks.size - first)
      }
      if (roll < 0.07 || !marks || g.curPos.z < z + 10)
        throw Error('Drift failed ' + JSON.stringify({ roll, marks, trace }))
      return [title, 'roll (rad)', roll, 'marks added', marks, trace]
    } else if (id !== 'camelrock') {
      for (let i = 0; i < 41 && g.curPos.z < z + 13; i++) drive(4, 0.64)
      if (g.curPos.z < z + 13 || Math.abs(g.curPos.x - x) > 2.2)
        throw Error('Lane blocked ' + id + ' ' + g.curPos.z + ' ' + g.curPos.x)
    }
    return [
      title,
      saved.discovered,
      obj.children.map((m) => [m.name, m.geometry.index.count / 3]),
      Math.round(g.curPos.z - z),
    ]
  }
}
