;() => {
  const g = game,
    r = g.rig.renderer,
    canvas = r.domElement
  const timing = Desert.timing
  const hud = () =>
    [...document.querySelectorAll('button, [role="button"], canvas')]
      .filter(
        (el) =>
          el.getBoundingClientRect().width > 0 &&
          getComputedStyle(el).position !== 'static',
      )
      .map((el) => {
        const { width, height, x, y } = el.getBoundingClientRect()
        return [el.id || el.className, x, y, width, height].join('/')
      })
  const data = () => [
    g.tier,
    timing.level,
    timing.changes,
    canvas.width,
    canvas.height,
    +r.getPixelRatio().toFixed(3),
    g.vehicle.telemetry.speedKph,
  ]
  const step = (hz, t) => {
    for (let i = 0; i < hz * t; i++) {
      const q = Desert.frameBudget(g, 1 / hz)
      if (q) g.applyQuality(q)
    }
  }
  let screen, first
  window.stage = (name) => {
    if (name === 'fresh') {
      light(0.445)
      drive(18)
      screen = hud()
      first = canvas.width
      if (g.settings.quality !== 'auto') throw Error('Require Auto')
    }
    if (name === 'steady') {
      step(30, 22)
      if (timing.changes || first !== canvas.width)
        throw Error('Premature reduction')
    }
    if (name === 'slow') {
      step(21, 10)
      if (!timing.changes || first <= canvas.width) throw Error('No response')
    }
    if (name === 'hot') {
      step(17, 19)
      if (timing.level !== 4) throw Error('Incomplete scaling')
    }
    if (name === 'recover') {
      step(30, 135)
      if (timing.level !== 0) throw Error('Quality failed to recover')
    }
    if (name === 'manual') {
      g.settings.quality = 'low'
      g.applyQuality('low')
      const pix = canvas.width
      step(10, 20)
      if (timing.level || pix !== canvas.width)
        throw Error('Manual override failed')
    }
    if (JSON.stringify(screen) !== JSON.stringify(hud()))
      throw Error('Control bounds changed while scaling')
    return [screen.length, ...data()]
  }
}
