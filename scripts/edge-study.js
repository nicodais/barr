// Render exactly the same game, including exposure and stationary
// suspension. Hold wheel LOD during supersampled reference exposures.
// Interleave very small pans to catch shimmer on the roof and racks.
;() => {
  const g = game,
    r = g.rig.renderer
  const W = r.domElement.width,
    H = r.domElement.height
  let detail = false,
    last = ''
  window.stage = async (name) => {
    restoreCamera()
    let [shot, index, res] = name.split('-')
    let hi = res === 'hi'
    r.setDrawingBufferSize(W, H, 1)
    const hour =
      shot === 'moon'
        ? 0
        : shot === 'dusk'
          ? 0.912
          : shot === 'sun'
            ? 0.79
            : shot === 'day'
              ? 0.366
              : 0.116
    if (last !== shot) {
      light(hour)
      drive(last ? 4 : 140)
      if (shot === 'moon' && g.starlight) await g.starlight()
      last = shot
    }
    const views = {
      rail: [-3.75, 1.76, -4.54, 0.135, 0.54, -0.67, 44],
      day: [0.6, 2.68, -7.48, 0, 0.52, 0, 57],
      sun: [0.68, 1.04, -6.5, 0, 0.28, 0.2, 55],
      moon: [0, 1.98, -7.62, 0, 0.36, 1.26, 58],
      dawn: [4.92, 0.62, 4.53, 0.09, 0.14, -0.13, 48],
      dusk: [-3.38, 0.77, -4.09, 0, 0.22, -0.2, 43],
      tread: [-2.95, -0.49, -2.05, -0.73, -0.59, -1.35, 38],
    }
    const p = views[shot]
    p[4] += (Number(index) || 0) * 0.0048
    pose(...p)
    if (!detail) {
      inspectFrame(() => {})
      g.view.wheelDetail = () => {}
      detail = true
    }
    if (hi) r.setDrawingBufferSize(W * 3, H * 3, 1)
    const cam = g.chase.camera
    return [
      r.domElement.width,
      r.domElement.height,
      +cam.fov.toFixed(2),
      ...cam.position.toArray().map((x) => +x.toFixed(2)),
    ]
  }
}
