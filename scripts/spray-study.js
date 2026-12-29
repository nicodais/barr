// Inspect the same exposure with separate emitters. The WebGL path uses
// the engine's points. The GPU path expands each point in a separate mesh.
;() => {
  const g = game,
    c = g.vehicle,
    t = c.telemetry,
    s = c.soil,
    scene = g.rig.scene
  let launched = false
  const trim = (x) => Number(x.toFixed(3))
  const marked = () =>
    s.wheels.map((w) =>
      [w.load, w.bank, w.cut, w.side, w.shear, w.work / 1e3].map(trim),
    )
  window.stage = (name) => {
    if (!launched) {
      light(0.78)
      drive(15)
      drive(59, 1)
      drive(9, 1, 0.49, 0, 0.51)
      drive(10, 0.95, 0.68, 0, 0.46)
      launched = true
    }
    const layers = ['dust', 'fans', 'sand', 'only', 'naked', 'clear']
    if (layers.includes(name)) {
      restoreCamera()
      pose(-3.96, 0.08, -3.63, -0.67, -0.49, -0.72, 49)
      g.dust.points.visible = !Desert.renderer && name === 'dust'
      g.grains.mesh.visible = name === 'dust' || name === 'sand'
      g.sandSpray.mesh.visible = ['dust', 'fans', 'sand'].includes(name)
      scene.getObjectByName('Wind and tyre transport').visible = [
        'dust',
        'fans',
      ].includes(name)
      const wedges = scene.getObjectByName('Displaced sand')
      if (wedges) wedges.visible = !['naked', 'clear'].includes(name)
    } else {
      restoreCamera()
      if (name === 'wide') drive(2, 0.92, 0.44)
      if (name === 'side') pose(-5.4, 0.06, -0.95, -0.2, -0.36, -0.42, 48)
      if (name === 'catch') drive(10, 0.98, 0.21)
      if (name === 'slide') pose(-3.55, -0.26, -2.26, -0.68, -0.59, -1.18, 48)
      if (name === 'pass') drive(10, 0.6, -0.4)
      if (name === 'rear') pose(-1.52, -0.21, -4.57, -0.3, -0.49, -1.74, 49)
      if (name === 'exit') drive(25, 0.84)
    }
    return [trim(t.speedKph), trim(t.slipAngle), trim(s.drag), marked()]
  }
}
