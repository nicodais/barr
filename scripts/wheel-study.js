// Run with rally-study.py --capture and --shots wagon-chase,wagon-close,...
;() => {
  const g = game,
    r = g.rig.renderer,
    c = g.chase.camera
  let car, inspection
  window.stage = (name) => {
    const [model, shot] = name.split('-')
    if (car !== model) {
      g.settings.vehicle.body = car = model
      g.settings.vehicle.wheels =
        { pickup: 'steel', wagon: 'beadlock', suhail: 'alloy' }[model] ||
        'beadlock'
      g.applyBodyTuning()
      g.rebuildVehicleView()
      // Record the actual assembled rim and tyre. A mesh density change
      // must not hide an unintended lower-detail swap at the camera.
      inspection = g.view.wheels.map((w) =>
        w.userData.spin.children.slice(0, 2).map((m) => m.geometry),
      )
      g.restartRun(true)
      drive(98)
      if (g.view.wheels.length !== (model === 'moto' ? 2 : 4))
        throw Error('wrong wheels ' + car)
    }
    if (shot === 'close') orbit(2.52, 0.03, -2.83, 0.68, -0.22, -1.18, 42)
    if (shot === 'pan') orbit(5.25, 0.67, 4.93, 0, -0.03, 0, 44)
    if (shot === 'chase') drive(35, 0.68)
    if (shot === 'slide') {
      drive(33, 1)
      drive(14, 0.92, -0.65, 0, 0.52)
    }
    if (shot === 'fender') orbit(-1.94, 0.06, 2.35, -0.54, -0.21, 1.21, 43)
    if (shot === 'wide') orbit(-6.49, 0.67, -5.21, 0, -0.09, 0.66, 51)
    Desert.field(g)
    g.view.wheelDetail?.(c, r.domElement.height)
    const counts = g.view.wheels.map((w) => {
      const o = w.userData.spin.children[0]
      return (o.geometry.index || o.geometry.attributes.position).count / 3
    })
    if (
      model !== 'moto' &&
      ['close', 'fender'].includes(shot) &&
      !g.view.wheels.some((w, i) =>
        inspection[i].every(
          (geo, k) => geo === w.userData.spin.children[k].geometry,
        ),
      )
    )
      throw Error('no inspection tyre at ' + name)
    if (
      model !== 'moto' &&
      shot === 'wide' &&
      (Math.max(...counts) > 3000 ||
        g.view.wheels.some((w, i) =>
          inspection[i].some(
            (geo, k) => geo === w.userData.spin.children[k].geometry,
          ),
        ))
    )
      throw Error('full tyres at distance')
    return [counts, r.info.memory.geometries, r.info.memory.textures]
  }
}
