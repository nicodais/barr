// Run with rally-study.py --mobile --mode 4 --region delivery
// --script scripts/dispatch-study.js --shots depot,north,east,west --capture.
// Look at each kiosk from the approach that drivers see while refilling.
;() => {
  const g = game
  const shops = g.regionPois().filter((p) => p.service?.cafe)
  const rings = {
    depot: [0, 0],
    north: [-138, 144],
    east: [212, -30],
    west: [-128, -110],
  }
  if (shops.length !== 4) throw Error('Missing refill stops')
  const signs = new Set(),
    materials = []
  g.worldProps.traverse((m) => {
    if (m.name !== 'Karak • كرك') return
    signs.add(m.material.map)
    materials.push(m.material)
  })
  if (materials.length !== shops.length) throw Error('Missing tea signs')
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
    const p = shops[Object.keys(rings).indexOf(name)]
    const [x, z] = rings[name]
    const d = Math.hypot(x - p.x, z - p.z)
    const dx = (x - p.x) / d,
      dz = (z - p.z) / d
    g.placeOnCourse(x, z, 0, 0)
    drive(3, 0.14)
    drive(20)
    g.scatter.visitNearby(p.x, p.z, (item) => {
      if (Math.hypot(item.x - p.x, item.z - p.z) < 2.65)
        throw Error('Ground cover intersects ' + name + ' café')
    })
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
