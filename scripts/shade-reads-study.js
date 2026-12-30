// rally-study.py --webkit --mobile --mode 1 --region liwa --quality low
//  --script scripts/shade-reads-study.js --shots dawn,noon,run,drift,lip,wide
// Render the real terrain by itself. Compare the two conditional shadow
// reads with the unbounded version at exactly the same physics tick.
// Count covered pixels at the branch sites, not GPU instructions or time.
;() => {
  const { rig, terrain, chase } = game
  const r = rig.renderer,
    gl = r.getContext()
  const scene = rig.scene,
    camera = chase.camera
  const mode = { value: 0 }
  const mats = new Set([terrain.material, terrain.surface.mesh.material])
  for (const mat of mats) {
    const previous = mat.onBeforeCompile,
      key = mat.customProgramCacheKey()
    mat.customProgramCacheKey = () => key + '-reads'
    mat.onBeforeCompile = function (shader, ...args) {
      previous.call(this, shader, ...args)
      shader.uniforms.studyMode = mode
      const replace = (pattern, code) => {
        const s = shader.fragmentShader
        shader.fragmentShader = s.replace(pattern, code)
        if (s === shader.fragmentShader) throw Error('Missing ' + pattern)
      }
      replace(
        'float driveShadow(',
        'uniform int studyMode; float bodyRead=0.; float driveShadow(',
      )
      replace(
        'if(!projects && range2>=16.)',
        'if(studyMode!=1 && !projects && range2>=16.)',
      )
      replace(
        'if(projects)mask=',
        'if(projects)bodyRead=1.; if(studyMode==1||projects)mask=',
      )
      replace('if(stampEdge<.495)', 'if(studyMode==1||stampEdge<.495)')
      replace(
        /}\s*$/,
        'if(studyMode==2) gl_FragColor=vec4(1.,bodyRead,stampEdge<.495?1.:0.,1.);}',
      )
    }
    mat.needsUpdate = true
  }
  scene.background = null
  r.setClearColor(0, 1)
  const pixels = Array.from(
    { length: 3 },
    () => new Uint8Array(4 * gl.drawingBufferWidth * gl.drawingBufferHeight),
  )
  window.stage = async (name) => {
    restoreCamera()
    if (name === 'dawn') {
      light(0.135)
      drive(12)
    } else if (name === 'noon') {
      light(0.45)
      drive(15)
    } else if (name === 'run') {
      light(0.755)
      drive(62, 1)
    } else if (name === 'drift') {
      drive(20, 1, 0.61, 0, 0.35)
    } else if (name === 'lip') {
      drive(19, 0, 0, 1)
      pose(-1, 0.47, -5.78, -1, -0.86, -3.39, 46)
    } else if (name === 'wide') {
      light(0.159)
      drive(8)
      pose(15, 36, -71, 0, 0, 0, 76)
    } else throw Error(name)
    // Light-space projections and the rock atlas are fitted on draw,
    // after the last simulated frame. Refresh them before isolating sand.
    inspectFrame(() => {})
    const area = terrain.sand.uScatterBounds.value
    if (
      Math.abs(game.renderPos.x - area.x - 0.5 / area.z) > 5 ||
      Math.abs(game.renderPos.z - area.y - 0.5 / area.z) > 5
    )
      throw Error('Stale shadow atlas')
    await liveFrame(() => {
      const hidden = []
      scene.traverse((o) => {
        if (o.visible && o.material && !mats.has(o.material)) {
          hidden.push(o)
          o.visible = false
        }
      })
      for (let i = 0; i < 3; i++) {
        mode.value = i
        r.clear()
        r.render(scene, camera)
        gl.readPixels(
          0,
          0,
          gl.drawingBufferWidth,
          gl.drawingBufferHeight,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          pixels[i],
        )
      }
      for (const o of hidden) o.visible = true
    })
    let ground = 0,
      body = 0,
      scatter = 0,
      maxDelta = 0,
      changed = 0
    const [a, b, mask] = pixels
    for (let i = 0; i < a.length; i += 4) {
      if (mask[i] === 255) {
        ground++
        if (mask[i + 1] > 127) body++
        if (mask[i + 2] > 127) scatter++
      }
      const delta = Math.max(
        Math.abs(a[i] - b[i]),
        Math.abs(a[i + 1] - b[i + 1]),
        Math.abs(a[i + 2] - b[i + 2]),
      )
      if (delta) changed++
      maxDelta = Math.max(maxDelta, delta)
    }
    const result = { ground, body, scatter, changed, maxDelta }
    if (!ground || maxDelta > 1) throw Error(JSON.stringify(result))
    return result
  }
}
