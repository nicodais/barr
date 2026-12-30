// rally-study.py --mode 3 --region fossilrock --mobile --textures
// --script scripts/shrub-study.js --capture --shots park,brush,thorn,stalk,approach,plain,run,slide
// Locate plants in the simulation, independent of render LOD and visibility.
;() => {
  const g = game,
    camera = g.chase.camera,
    take = window.shoot,
    targets = {}
  let anchor, stats
  function consider(kind, x, y, z, size) {
    const d = Math.hypot(x - g.renderPos.x, z - g.renderPos.z)
    if (d < 5 || size < 0.81 || (targets[kind]?.d ?? Infinity) <= d) return
    targets[kind] = { x, y, z, size, d }
  }
  function choose() {
    for (let i = -2; i <= 2; i++)
      for (let j = -2; j <= 2; j++)
        g.visitCover(g.renderPos.x + 18 * i, g.renderPos.z + 18 * j, (o) => {
          if (o.type !== 'brush' && o.type !== 'thorn') return
          const m = o.mat.elements
          consider(o.type, m[12], m[13], m[14], o.width)
        })
    for (const row of g.scatter.cells.values())
      for (const o of row)
        if (o.seated && o.species === 'bush')
          consider('stalk', o.x, o.pose.elements[13], o.z, o.scale)
    if (!targets.brush || !targets.thorn || !targets.stalk)
      throw Error('Plants not found ' + JSON.stringify(targets))
  }
  function aim(kind, range) {
    const { x, y, z, size } = targets[kind]
    const dx = g.renderPos.x - x,
      dz = g.renderPos.z - z
    const r = range / Math.hypot(dx, dz)
    const u = x + dx * r,
      v = z + dz * r
    camera.position.set(
      u,
      Math.max(y + 0.56 * size + 0.086 * range, g.groundAt(u, v) + 0.56),
      v,
    )
    camera.lookAt(x, y + size * (kind === 'thorn' ? 0.2 : 0.38), z)
    camera.fov = 49
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld(true)
  }
  function restore() {
    camera.position.copy(anchor.position)
    camera.quaternion.copy(anchor.quaternion)
    camera.fov = anchor.fov
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld(true)
  }
  const watched = new WeakSet()
  function watch() {
    g.rig.scene.traverse((m) => {
      if (
        !m.isInstancedMesh ||
        watched.has(m) ||
        !/^(brush|thorn|Survey · bush)/.test(m.name)
      )
        return
      watched.add(m)
      const before = m.onBeforeRender
      m.onBeforeRender = function (...args) {
        before.apply(this, args)
        if (args[2] !== camera) return
        const n = m.count,
          triangles = (m.geometry.index.count / 3) * n
        stats.triangles += triangles
        stats.instances += n
        stats.batches[m.name] = n
      }
    })
  }
  window.stage = async (name) => {
    if (name === 'park') {
      light(0.426)
      drive(32)
      anchor = camera.clone()
      choose()
    } else if (targets[name]) aim(name, 2.26)
    else if (name === 'approach') aim('stalk', 6.5)
    else if (name === 'plain') aim('stalk', 16)
    else if (name === 'run') {
      restore()
      drive(91, 1)
    } else if (name === 'slide') drive(16, 1, 0.64, 0, 0.51)
    else throw Error(name)
    Desert.field(g)
    stats = { triangles: 0, instances: 0, batches: {} }
    watch()
    const frame = await take()
    window.shoot = async () => frame
    if (!stats.instances) throw Error('No vegetation at ' + name)
    stats.textures = window.textureBudget?.(name === 'park' || name === 'slide')
    if (name === 'park') {
      stats.targets = targets
      stats.kit = g.fieldSource
      stats.sand =
        Desert.sandChannels?.format ||
        (Desert.sandChannels ? 'canvas' : 'original')
    }
    return stats
  }
}
