// Compare identical body, camera and surface geometry under the selectable light presets.
// A repeated view also detects a renderer drawing before map hydration has finished.
;() => {
  const g = game,
    c = g.chase.camera,
    r = g.rig.renderer
  const hours = {
    dawn: 0.128,
    day: 0.41,
    sunset: 0.777,
    dusk: 0.912,
    blue: 0.846,
    night: 0.964,
  }
  const shots = {
    pan: [5.25, 0.67, 4.93, 0, -0.03, 0, 44],
    chase: [0, 2.18, -7.46, 0, 0.41, 0.08, 57],
    tread: [1.871, -0.325, -3.59, 0.72, -0.46, -1.32, 43],
    low: [-6, 0.41, -2.5, 0, 0.09, 0.44, 46],
    face: [-4, 1.32, 9, 0, -0.12, 0, 35],
    range: [21, 16, -17, 0, -1, 4, 62],
    sky: [-2, 1.13, -5.1, 0, 0.47, 0.41, 62],
    nose: [1.87, 0.02, 3.54, 0.36, -0.07, 1.18, 42],
  }
  const fmt = (values) => values.map((n) => Number(n.toFixed(4)))
  let tick = false
  window.stage = (name) => {
    if (name.startsWith('hide-')) {
      const hide = {
        fan: g.sandSpray.mesh,
        salt: g.rig.scene.getObjectByName('Skipping sand'),
        wind: g.rig.scene.getObjectByName('Wind and tyre transport'),
        dust: g.dust.mesh,
        tracks: g.tracks.mesh,
        grains: g.grains.mesh,
      }
      const m = hide[name.slice(5)]
      if (m) {
        m.visible = false
        return [m.id, m.name]
      }
      return Object.keys(hide).filter((t) => hide[t])
    }
    if (name.startsWith('track-')) {
      restoreCamera()
      const step = name.slice(6)
      if (step === 'entry') {
        light(0.723)
        drive(44)
        drive(65, 1)
      } else if (step === 'load') {
        drive(14, 0.95, -0.63, 0, 0.55)
      } else if (step === 'release') {
        drive(20, 0.86, 0.21)
      } else if (step === 'coast') {
        drive(18)
      } else throw Error(step)
      const samples = g.vehicle.soil.wheels.map((w) => +w.fill.toFixed(3))
      if (samples.some((v) => v < 0 || v > 1 || !Number.isFinite(v)))
        throw Error('Invalid tread coatings')
      if (step === 'load' && Math.max(...samples) < 0.09)
        throw Error('No loose sand in tread')
      pose(1.868, -0.19, -3.38, 0.81, -0.46, -1.53, 41)
      g.view.wheelDetail?.(c, r.domElement.height)
      for (const mount of g.view.wheels) {
        const tyre = mount.userData.spin.children[0]
        if (!tyre.geometry.hasAttribute('rubberMask'))
          throw Error('Tyre missing mask')
      }
      return samples
    }
    const [hour, shot] = name.split('-')
    if (!shots[shot] || !hours[hour]) throw Error(name)
    light(hours[hour])
    if (!tick) {
      drive(40)
      drive(21, 0.63)
      drive(21, 0, 0, 0.23)
      drive(87)
      tick = true
    }
    drive(3)
    const maps = ['aerial_beach_01', 'dense_sand'].flatMap((scan) =>
      ['color', 'normal', 'roughness'].map((kind) => Desert.map(scan, kind)),
    )
    if (maps.some((m) => !m?.image?.width))
      throw Error('Missing ground textures')
    orbit(...shots[shot])
    Desert.field(g)
    g.view.wheelDetail?.(c, r.domElement.height)
    const h = g.rig.hemi,
      s = g.rig.sun,
      f = g.rig.fog
    return {
      sun: fmt(g.sunDir.toArray()),
      key: fmt([...s.color.toArray(), s.intensity]),
      sky: fmt([...h.color.toArray(), h.intensity]),
      shade: fmt(h.groundColor.toArray()),
      fog: fmt([...f.color.toArray(), f.near, f.far]),
      time: g.timeOfDay.time,
    }
  }
}
