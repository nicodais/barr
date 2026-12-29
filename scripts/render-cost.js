// Cost of the actual submitted meshes, including draws nested under the
// vehicle and batches whose instance counts are packed only during render.
;() => {
  const g = game
  const r = g.rig.renderer
  const camera = g.chase.camera
  const locate = (o) => {
    const path = []
    let category = 'other'
    while (o && o !== g.rig.scene) {
      if (o === g.view?.root) category = 'player'
      else if (o === g.scatter.group) category = 'scatter'
      else if (o === g.worldProps) category = 'landmarks'
      else if (o === g.terrain.group) category = 'terrain'
      else if (o === g.convoys.bodies.group || o === g.dayTraffic.bodies.group)
        category = 'traffic'
      path.unshift(o.name || o.parent?.children.indexOf(o) || '0')
      o = o.parent
    }
    return [category, path.join('/')]
  }
  window.stage = async (name) => {
    switch (name) {
      case 'dawn':
        light(0.128)
        break
      case 'slide':
        drive(63, 1)
        drive(13, 0.92, -0.58, 0, 0.57)
        break
      case 'crest':
        drive(165, 1)
        break
      case 'dive':
        drive(213, 1)
        break
      case 'road':
        drive(90, 1, 0.33)
        break
      case 'path':
        drive(90, 1, -0.29)
        break
      case 'foot':
        drive(120, 1)
        break
      case 'low':
        pose(3.3, 0.39, -4.11, 0.6, -0.09, -0.6, 52)
        break
      case 'tail':
        pose(0.02, 0.36, -4.46, 0.41, 0.1, 0.3, 48)
        break
      case 'front':
        pose(-2.9, 0.4, 5.1, 0, 0.14, 0.2, 52)
        break
      default:
        break
    }
    const list = [],
      sums = {},
      clean = []
    g.rig.scene.traverse((o) => {
      if (!o.isMesh) return
      const old = o.onBeforeRender
      o.onBeforeRender = function (...args) {
        old.apply(this, args)
        const geo = o.geometry
        const one = Math.floor(
          Math.min(
            geo.drawRange.count,
            (geo.index || geo.attributes.position).count,
          ) / 3,
        )
        const n = o.isInstancedMesh
          ? o.count
          : geo.isInstancedBufferGeometry
            ? geo.instanceCount
            : 1
        const [group, path] = locate(o)
        const summary = (sums[group] ??= { calls: 0, tri: 0, verts: 0 })
        summary.calls++
        summary.tri += n * one
        const vertices = geo.attributes.position.count
        summary.verts += vertices * n
        const vector = o.getWorldPosition(camera.position.clone())
        const distance = Math.round(vector.distanceTo(camera.position))
        list.push([
          group,
          path,
          geo.type,
          o.material.name || o.material.type,
          distance,
          n,
          vertices,
          one,
          one * n,
        ])
      }
      clean.push(() => (o.onBeforeRender = old))
    })
    r.info.reset()
    try {
      await liveFrame(() => Desert.draw())
    } finally {
      clean.forEach((f) => f())
    }
    list.sort((a, b) => b.at(-1) - a.at(-1))
    return JSON.stringify({
      sums,
      list,
      calls: r.info.render.drawCalls ?? r.info.render.calls,
      tri: r.info.render.triangles,
    })
  }
}
