// Reproduce the bright lines along the dune tops during the Lahbab launch.
// Hold the exact pose and sun for pixel-phase and resolution comparisons.
// rally-study.py --mode 1 --region lahbab --mobile --capture --textures
// --script scripts/crest-study.js --shots full,low,phase1,phase2,phase3,high
;() => {
  const g = game,
    c = g.chase.camera,
    r = g.rig.renderer
  const w = r.domElement.width,
    h = r.domElement.height
  const capture = shoot
  light(0.135)
  drive(12)
  light(0.56)
  drive(3)
  light(0.76)
  drive(78, 1)
  const key = g.sunDir.clone(),
    intensity = g.rig.sun.intensity,
    environment = g.rig.scene.environmentIntensity
  const position = c.position.clone(),
    quaternion = c.quaternion.clone(),
    fov = c.fov
  window.stage = async (name) => {
    c.position.copy(position)
    c.quaternion.copy(quaternion)
    c.fov = fov
    c.clearViewOffset()
    g.sunDir.copy(key)
    g.rig.sun.intensity = intensity
    g.rig.scene.environmentIntensity = environment
    const native = name === 'full'
    const scale = name === 'high' ? 3 : 1
    const W = native ? w : 448 * scale,
      H = native ? h : 218 * scale
    if (W !== r.domElement.width || H !== r.domElement.height)
      r.setDrawingBufferSize(W, H, 1)
    if (name.startsWith('phase'))
      c.setViewOffset(448, 218, 0, +name.slice(5) * 0.25, 448, 218)
    if (name === 'diffuse') g.rig.scene.environmentIntensity = 0
    if (name === 'ambient' || name === 'sky') g.rig.sun.intensity = 0
    if (name === 'sky') g.sunDir.set(0, -1, 0)
    if (name === 'zoom') {
      c.fov = 17
      c.rotateX(0.42)
    }
    c.updateProjectionMatrix()
    c.updateMatrixWorld(true)
    const frame = await capture()
    window.shoot = async () => frame
    return {
      width: W,
      height: H,
      fov: c.fov,
      sun: g.sunDir.toArray(),
      light: g.rig.sun.intensity,
      eye: c.position.toArray(),
      render: r.info.render.triangles,
      ...textureBudget(),
    }
  }
}
