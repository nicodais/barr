// Record submitted triangles by owner without keeping references to geometry
// after a draw. Use --mobile --lite --render-on start,ghaf,watchtower,dune.
;() => {
  const g = game,
    scene = g.rig.scene,
    camera = g.chase.camera
  const roots = new Map()
  for (const key in g) {
    const item = g[key]
    if (!item || typeof item !== 'object') continue
    for (const obj of [item, item.mesh, item.group, item.root])
      if (obj?.isObject3D) roots.set(obj, key)
  }
  const describe = (o) => roots.get(o) || o.name || o.type
  let stats = new Map()
  for (const root of scene.children)
    root.traverse((o) => {
      if (!o.geometry) return
      const old = o.onBeforeRender
      o.onBeforeRender = function (r, s, c, b, m, ...args) {
        if (c === camera) {
          const id = describe(root)
          const total = stats.get(id) || [0, 0]
          const count = Math.min(
            b.drawRange.count,
            b.index?.count ?? b.attributes.position.count,
          )
          total[0]++
          total[1] += Math.ceil((count * (o.isInstancedMesh ? o.count : 1)) / 3)
          stats.set(id, total)
        }
        old.call(this, r, s, c, b, m, ...args)
      }
    })
  window.stage = (name) => {
    const previous = [...stats.entries()].sort((a, b) => b[1][1] - a[1][1])
    const total = previous.reduce(
      (v, [, pair]) => [v[0] + pair[0], v[1] + pair[1]],
      [0, 0],
    )
    stats.clear()
    const result = {
      total,
      draws: previous.slice(0, 12),
      covered: g.terrain.coveredTriangles,
      offscreen: g.terrain.culledContact,
    }
    if (name === 'start') {
      drive(34, 1)
      const b = new Set()
      g.worldProps.traverse((o) => {
        if (!o.geometry) return
        for (const a of [
          ...Object.values(o.geometry.attributes),
          o.geometry.index,
        ])
          if (a?.array) b.add(a.array.buffer)
      })
      result.landmarkMiB = +(
        [...b].reduce((r, v) => r + v.byteLength, 0) / 1048576
      ).toFixed(2)
      g.menu.syncPerf()
      result.note = g.menu.perfNote.textContent
      if (Desert.mobile && result.note.match(/fps/g)?.length !== 1)
        throw Error('Missing or duplicate mobile rate ' + result.note)
      result.combined = !!Desert.sandChannels
      result.panels = !!g.view.chaseFaces
      result.landmarks = g.worldProps.children.flatMap((o) =>
        o.children.map((x) => x.name),
      )
    } else if (name === 'dune') drive(78, 1, 0.1)
    else if (name === 'slide') drive(15, 0.68, 0.7, 0, 0.59)
    else if (name !== 'end') {
      const target = g.worldProps.getObjectByName(name)
      if (!target) throw Error('No landmark ' + name)
      const sphere = target.userData.landmarkBounds,
        p = sphere.center
      const side = name === 'ghaf' ? 10 : 18
      camera.position.set(p.x + side, p.y + 4, p.z + side)
      camera.lookAt(p)
      camera.updateMatrixWorld(true)
    }
    return result
  }
}
