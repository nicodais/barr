// rally-study.py --region lahbab --mode 3 --mobile --capture
//   --script scripts/pylon-study.js --shots approach,wide,along,cross,bank,foot,plate
// Hold each physical tower in place and use the production detail switches.
;() => {
  const g = game,
    c = g.chase.camera,
    site = g.worldProps.getObjectByName('pylons')
  const { x, z } = g.regionPois().find((p) => p.id === 'pylons')
  const capture = shoot
  let calls,
    triangles,
    bytes = 0
  site.traverse((o) => {
    if (!o.isMesh) return
    const geo = o.geometry
    for (const a of [...Object.values(geo.attributes), geo.index])
      bytes += a.array.byteLength
    const render = o.onBeforeRender
    o.onBeforeRender = function (...args) {
      render.apply(this, args)
      if (args[2] === c) {
        calls++
        triangles += Math.min(geo.drawRange.count, geo.index.count) / 3
      }
    }
  })
  const shots = {
    approach: [0.735, 360, 124, 47, 56],
    wide: [0.45, 250, -185, 45, 48],
    along: [0.717, 168, 269, 51, 59],
    cross: [0.158, 177, -151, 38, 54],
    bank: [0.65, 94, -82, 32, 55],
    foot: [0.74, -7, -29, 4, 56],
    plate: [0.42, 9, 2.5, 2.5, 53],
  }
  window.stage = async (name) => {
    const [sun, side, dz, h, fov] = shots[name]
    light(sun)
    if (name === 'approach') {
      g.placeOnCourse(x + 9, z - 16, 0, 0)
      drive(96)
    } else drive(3)
    const y = g.groundAt(x, z),
      target = y + (name === 'plate' ? 2.9 : 8)
    // The eastern slipface at Al Badayer hides the towers from Lahbab's
    // camera offsets. Approach from the west and clear the nearer ridges.
    // A submitted draw alone does not guarantee a usable comparison.
    const west = g.settings.region === 'badayer' && h > 10 && name !== 'along'
    const dx = west ? -side : side
    let eye = Math.max(g.groundAt(x + dx, z + dz) + 1.18, y + h)
    if (west) {
      for (let i = 1; i <= 96; i++) {
        const t = i / 96
        const floor = g.groundAt(x + t * dx, z + t * dz)
        eye = Math.max(eye, target + (floor + 4 - target) / t)
      }
    }
    c.position.set(x + dx, eye, z + dz)
    c.lookAt(x, target, z)
    c.fov = fov
    c.updateProjectionMatrix()
    c.updateMatrixWorld(true)
    calls = triangles = 0
    const result = await capture()
    window.shoot = async () => result
    if (!calls || !triangles)
      throw Error('Missing transmission line at ' + name)
    return {
      calls,
      triangles,
      bytes,
      discovered: g.progress.discovered.has('pylons'),
    }
  }
}
