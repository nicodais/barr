// Compare actual scene draws with unchanged fixed-tick inputs on each backend.
;() => {
  const g = game,
    r = g.rig.renderer
  const capture = window.shoot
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
