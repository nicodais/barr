// Use with rally-study.py --script scripts/minimap-study.js --shots ready,drive,turn --capture --hud.
;() => {
  const g = game
  const canvas = document.querySelector('#ui .mini-map')
  if (!canvas) throw Error('Missing minimap')
  window.stage = (name) => {
    if (name === 'ready') drive(16)
    if (name === 'drive') drive(108, 1, 0.01)
    if (name === 'turn') drive(57, 0.75, 0.5, 0, 0.27)
    const p = canvas.getBoundingClientRect()
    const style = getComputedStyle(canvas)
    const rgba = canvas
      .getContext('2d')
      .getImageData(0, 0, canvas.width, canvas.height).data
    const at = (canvas.width * canvas.height + canvas.width) * 2
    if (!rgba[at + 3] || rgba[at] < 230 || style.pointerEvents !== 'none')
      throw Error('Player marker missing or blocking input')
    return {
      classes: document.body.className,
      rect: [p.x, p.y, p.width].map(Math.round),
      heading: Math.round(Math.atan2(g.forward.x, g.forward.z) * 57.296),
      route: g.lap?.course?.gates,
      range: g.sprint?.run?.index,
      goal: g.karak?.route?.next,
    }
  }
}
