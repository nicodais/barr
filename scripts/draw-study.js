() => {
  const g = game,
    r = g.rig.renderer
  window.stage = async (name) => {
    if (name === 'crest') drive(165, 1)
    if (name === 'dive') drive(213, 1)
    if (name === 'road') drive(90, 1, 0.33)
    if (name === 'path') drive(90, 1, -0.29)
    if (name === 'foot') drive(120, 1)
    const groups = {}
    let sum = 0,
      seen = 0
    const saved = []
    g.rig.scene.traverse((o) => {
      if (!o.isMesh) return
      const original = o.onBeforeRender
      saved.push(() => {
        o.onBeforeRender = original
      })
      o.onBeforeRender = function (...args) {
        original.apply(this, args)
        const geo = o.geometry
        if (!geo) return
        const one = Math.floor(
          Math.min(
            geo.drawRange.count,
            (geo.index || geo.attributes.position).count,
          ) / 3,
        )
        const n = o.isInstancedMesh ? o.count : 1
        const name =
          o.name || o.parent?.name || o.material.name || String(o.material.type)
        const entry = (groups[name] ??= { count: 0, tris: 0, max: 0 })
        entry.count += n
        entry.tris += one * n
        entry.max = Math.max(entry.max, one)
        sum += one * n
        seen++
      }
    })
    r.info.reset()
    await liveFrame(() => Desert.draw())
    for (const fn of saved) fn()
    const top = Object.entries(groups)
      .sort((a, b) => b[1].tris - a[1].tris)
      .slice(0, 14)
    return [
      g.tier,
      sum,
      seen,
      r.info.render.triangles,
      ...top.map(
        ([name, o]) => name + '/' + o.count + '/' + o.max + '/' + o.tris,
      ),
    ]
  }
}
