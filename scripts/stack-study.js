// Compare actual scene draws with unchanged fixed-tick inputs on each backend.
;() => {
  const g = game,
    r = g.rig.renderer
  const capture = window.shoot
  // QA only. The game never reads the spray buffers back from the GPU.
  async function checkFlight(name) {
    const grains = g.grains
    if (grains.flight !== 'compute' || !grains.mesh.visible) return
    const values = new Float32Array(
      await r.getArrayBufferAsync(grains.geometry.attributes.aCenter),
    )
    const { elements: view } = g.chase.camera.matrixWorldInverse
    const src = grains.starts.array,
      velocity = grains.launches.array
    let count = 0,
      error = 0
    for (let i = 0; i < grains.geometry.instanceCount * 4; i += 4) {
      if (values[i + 3] <= 0) continue
      const t = grains.uniforms.uTime.value - src[i + 3]
      const f = (1 - Math.exp(-0.72 * t)) / 0.72
      const x = src[i] + f * velocity[i]
      const y = src[i + 1] + f * velocity[i + 1] - 5.55 * t * t
      const z = src[i + 2] + f * velocity[i + 2]
      for (let j = 0; j < 3; j++) {
        const expected =
          x * view[j] + y * view[j + 4] + z * view[j + 8] + view[j + 12]
        error = Math.max(error, Math.abs(values[i + j] - expected))
      }
      count++
    }
    if (!(error < 0.003) || (name === 'drift' && !count))
      throw Error('Spray projection diverged ' + error + ' / ' + count)
    return { count, maxErrorMm: +(1000 * error).toFixed(3) }
  }
  window.stage = async (name) => {
    if (name === 'dune') {
      light(0.762)
      drive(24)
    } else if (name === 'straight') drive(68, 1)
    else if (name === 'drift') drive(14, 0.94, -0.67, 0, 0.55)
    else if (name === 'rear') {
      drive(6, 0.92, -0.57, 0, 0.49)
      orbit(2.14, 0.064, -3.82, 0.51, -0.37, -1.42, 49)
    } else if (name === 'trail') {
      drive(17, 0.92, 0.22)
      orbit(4.27, 2.26, -5.51, 0, 0.02, -1, 53)
    } else if (name === 'stop') drive(130, 0, 0, 0.9)
    else throw Error(name)
    const frame = await capture()
    window.shoot = async () => frame
    return {
      textures: window.textureBudget?.(),
      terrain:
        Desert.sandChannels?.format ||
        (Desert.sandChannels ? 'canvas' : 'original'),
      field: g.fieldSource,
      grains: g.grains.mesh.geometry.instanceCount,
      flight: g.grains.flight || 'vertex',
      projection: await checkFlight(name),
      sandFiles: performance
        .getEntriesByType('resource')
        .map((entry) => entry.name.split('/').pop())
        .filter((name) =>
          /^(grain-|bed-|dense_sand-|aerial_beach_01-)/.test(name),
        ),
      support: r.isWebGPURenderer
        ? ['bc', 'astc', 'etc2'].filter((k) =>
            r.hasFeature('texture-compression-' + k),
          )
        : r
            .getContext()
            .getSupportedExtensions()
            .filter((k) => k.includes('compressed_texture')),
    }
  }
}
