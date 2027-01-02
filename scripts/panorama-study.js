// Re-render a single frozen HDR frame with each panorama order. No time,
// visibility, weather or physics update between the two pixel captures.
;(() => {
  const g = game
  const { rig, photo } = g
  const r = rig.renderer
  const gl = r.getContext()
  const { sky, ridges, scene } = rig
  const panels = [sky.mesh, ridges.mesh, scene.getObjectByName('Erg')]
  const old = [-1000, -900, -800]
  const late = panels.map((mesh) => mesh.renderOrder)
  if (late[0] <= 0 || late[0] >= late[1] || late[1] >= late[2])
    throw Error('Unexpected panorama order ' + late)
  const order = (values) =>
    panels.forEach((mesh, i) => (mesh.renderOrder = values[i]))
  function capture(render, camera, values) {
    order(values)
    r.setRenderTarget(photo.target)
    render(scene, camera)
    r.setRenderTarget(null)
    render(photo.quadScene, photo.quadCamera)
    const w = gl.drawingBufferWidth,
      h = gl.drawingBufferHeight
    const bytes = new Uint8Array(w * h * 4)
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, bytes)
    if (gl.getError() || !bytes.some((v, i) => i % 4 !== 3 && v > 50))
      throw Error('Missing frame')
    return bytes
  }
  window.stage = async (shot) => {
    const [region, kind] = shot.split('-')
    if (region !== g.settings.region) await g.changeRegion(region, true)
    if (kind === 'start') g.restartRun(true)
    light(kind === 'night' ? 0.04 : 0.76)
    drive(kind === 'turn' ? 27 : 8, 1, kind === 'turn' ? -0.76 : 0)
    if (kind === 'high') orbit(0, 18, -4, 0, 0, 5, 65)
    if (kind === 'low') orbit(3, 0.37, -4, 0, 1, 1, 59)
    if (kind === 'night') orbit(0, 1.4, -6, 0, 1.4, 0, 61)
    let result
    await liveFrame(() => {
      const render = r.render
      r.render = function (world, camera) {
        if (
          world === scene &&
          r.getRenderTarget() === photo.target &&
          !result
        ) {
          try {
            const a = capture(render, camera, old)
            const b = capture(render, camera, late)
            let n = 0,
              max = 0,
              sum = 0
            const changed = new Set()
            for (let i = 0; i < a.length; i++) {
              const d = Math.abs(a[i] - b[i])
              if (d) {
                n++
                changed.add(i >> 2)
              }
              sum += d
              max = Math.max(max, d)
            }
            result = { n, max, sum, bytes: a.length, pixels: changed.size }
            if (n) {
              const check = capture(render, camera, old)
              let repeat = 0
              for (let i = 0; i < a.length; i++) if (a[i] !== check[i]) repeat++
              const w = gl.drawingBufferWidth
              result.repeat = repeat
              result.first = [...changed]
                .slice(0, 5)
                .map((i) => [i % w, Math.floor(i / w)])
            }
          } finally {
            r.setRenderTarget(photo.target)
            order(late)
          }
        }
        return render(world, camera)
      }
      try {
        Desert.draw()
      } finally {
        r.render = render
      }
    })
    if (!result) throw Error('No HDR render')
    return result
  }
})()
