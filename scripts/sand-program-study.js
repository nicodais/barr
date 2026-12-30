// Check actual linked WebGL programs on a loaded track. The two ground
// materials already have separate programs. Only one should bind tyre maps.
// rally-study.py --mobile --textures --capture --script scripts/sand-program-study.js
// --shots sun,run,slide,rut,brake,night
;() => {
  const g = game,
    r = g.rig.renderer,
    gl = r.getContext(),
    capture = shoot
  function bindings(material) {
    const program = r.properties.get(material).currentProgram?.program
    if (!program || !gl.getProgramParameter(program, gl.LINK_STATUS))
      throw Error('No linked terrain program')
    const uniforms = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS)
    const maps = []
    for (let i = 0; i < uniforms; i++) {
      const u = gl.getActiveUniform(program, i)
      if (u.type === gl.SAMPLER_2D || u.type === gl.SAMPLER_CUBE)
        maps.push(u.name)
    }
    return { uniforms, maps: maps.sort() }
  }
  window.stage = async (name) => {
    restoreCamera()
    if (name === 'sun') {
      light(0.135)
      drive(12)
      light(0.56)
      drive(3)
    }
    if (name === 'run') {
      light(0.76)
      drive(78, 1)
    }
    if (name === 'slide') drive(19, 1, 0.57, 0, 0.78)
    if (name === 'rut') pose(-1.7, 0.49, -4.6, 0, -0.6, -2.5, 63)
    if (name === 'brake') {
      drive(9, 0, 0, 1)
      pose(2.1, 0.68, -7.2, 0, -0.26, -0.8, 56)
    }
    if (name === 'night') {
      light(0.94)
      drive(3, 0, 0, 1)
      pose(-2.2, 1, -5.7, 0, -0.26, -0.8, 56)
    }
    const frame = await capture()
    window.shoot = async () => frame
    const result = { ...textureBudget() }
    if (name === 'run') {
      const pair = Desert.sandChannels
      result.format = pair ? pair.format || 'canvas' : 'source'
      result.shared = pair && [
        Desert.map('aerial_beach_01', 'color') === pair.base,
        Desert.map('dense_sand', 'color') === pair.fine,
      ]
      result.textures = textureBudget(true).textures
      result.near = bindings(g.terrain.surface.mesh.material)
      result.outer = bindings(g.terrain.material)
      for (const map of ['uContactMap', 'uTreadField']) {
        if (!result.near.maps.includes(map))
          throw Error('Missing ' + map + ' at wheels')
        // Permit comparisons against the older, unspecialized game.
        if (
          g.terrain.material.defines.SHAMAL_PATCH === 0 &&
          result.outer.maps.includes(map)
        )
          throw Error('Unneeded ' + map + ' in outer sand')
      }
      for (const map of [
        'uSandColor',
        'uSandNormal',
        'uGrainNormal',
        'uReliefMap',
        'uBodyMap',
        'uWindNoise',
        'uScatterShade',
        ...(g.terrain.sand.uTrail ? ['uTrail'] : []),
      ])
        if (!result.near.maps.includes(map) || !result.outer.maps.includes(map))
          throw Error('Missing ' + map + ' in terrain')
    }
    return result
  }
}
