// Run with rally-study.py --mobile --mode 4 --region delivery
// --script scripts/dispatch-study.js --shots depot,north,east,west --capture.
// Add coffeehearth,falconry,majlis,cameltrack,fossilbed,watchtower for
// close-ups of the six receiving counters on their actual delivery slopes.
;() => {
  const g = game
  const shops = g.regionPois().filter((p) => p.service?.cafe)
  const rings = Object.fromEntries(
    ['depot', 'north', 'east', 'west'].map((key, i) => {
      const { x, z } = g.karak.run.cafes[i]
      return [key, [x, z]]
    }),
  )
  if (shops.length !== 4) throw Error('Missing refill stops')
  const signs = new Set(),
    materials = []
  g.worldProps.traverse((m) => {
    if (m.name !== 'Karak • كرك') return
    signs.add(m.material.map)
    materials.push(m.material)
  })
  if (materials.length !== shops.length) throw Error('Missing tea signs')
  function clear(name, x, z, radius) {
    const hits = {}
    function check(px, pz, w, key) {
      if (Math.hypot(px - x, pz - z) < radius + 0.58 * w)
        hits[key] = (hits[key] || 0) + 1
    }
    g.scatter.visitNearby(x, z, (o) => check(o.x, o.z, o.scale, o.species))
    g.visitCover(x, z, (o) =>
      check(o.mat.elements[12], o.mat.elements[14], o.width, o.type),
    )
    if (Object.keys(hits).length)
      throw Error(name + ' occupied by ' + JSON.stringify(hits))
  }
  function queue(name) {
    const site = g.regionPois().find((p) => p.id === name)
    const s = site.service
    const x = site.x + s.x,
      z = site.z + s.z
    const dx = s.sin,
      dz = s.cos
    g.placeOnCourse(x + dx * 15, z + dz * 15, 0, 0)
    drive(26)
    const rail = s.contacts[0]
    clear(name, site.x + rail.x, site.z + rail.z, Math.hypot(rail.hx, rail.hz))
    const c = g.chase.camera
    const y = g.groundAt(x, z)
    const a = x + dx * 5.74 + dz * 1.72,
      b = z + dz * 5.74 - dx * 1.72
    c.position.set(a, Math.max(y + 1.65, g.groundAt(a, b) + 1.29), b)
    c.lookAt(x, y + 1.29, z)
    c.fov = 34
    c.updateProjectionMatrix()
    c.updateMatrixWorld()
    Desert.field(g)
    return { count: s.count, height: y }
  }
  window.stage = (name) => {
    if (name === 'dispose') {
      // Optional last step with --render-on depot,north,east,west.
      if (signs.size !== 1) throw Error('Duplicated sign texture')
      let disposed = 0
      materials[0].map.addEventListener('dispose', () => disposed++)
      for (const m of materials) {
        if (disposed) throw Error('Sign released while still in use')
        m.dispose()
        m.dispose()
      }
      if (disposed !== 1)
        throw Error('Shared texture disposal count ' + disposed)
      return { boards: materials.length, disposed }
    }
    if (!rings[name]) return queue(name)
    const p = shops[Object.keys(rings).indexOf(name)]
    const [x, z] = rings[name]
    const d = Math.hypot(x - p.x, z - p.z)
    const dx = (x - p.x) / d,
      dz = (z - p.z) / d
    g.placeOnCourse(x, z, 0, 0)
    drive(3, 0.14)
    drive(20)
    clear(name, p.x, p.z, 2.65)
    const c = g.chase.camera
    const y = g.groundAt(p.x, p.z)
    c.position.set(
      p.x + dx * 6.6 + dz * 1.25,
      y + 1.89,
      p.z + dz * 6.6 - dx * 1.25,
    )
    c.lookAt(p.x, y + 1.55, p.z)
    c.fov = 38
    c.updateProjectionMatrix()
    c.updateMatrixWorld()
    return { signTextures: signs.size, x: p.x, y, z: p.z }
  }
}
