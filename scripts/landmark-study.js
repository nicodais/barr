// Inspect POIs on the active terrain with the production camera and fog.
;() => {
  const g = game,
    camera = g.chase.camera
  const list = g.worldProps.children
    .flatMap((group) => group.children)
    .filter((o) => o.userData.landmarkBounds)
  const dist = {
    falaj: 23,
    ghaf: 16,
    watchtower: 27,
    majlis: 15,
    oilwell: 20,
    pylons: 38,
    teastand: 7,
    famousdune: 16,
    falconry: 13,
    cameltrack: 26,
    coffeehearth: 6,
    oasis: 28,
    fossilbed: 16,
    tomb: 18,
  }
  window.stage = (name) => {
    if (name === 'survey') {
      const records = {}
      for (const item of list) {
        let tris = 0,
          count = 0
        const buffers = new Set()
        item.traverse((o) => {
          if (!o.geometry) return
          const mesh = o.geometry
          count++
          tris += (mesh.index?.count ?? mesh.attributes.position.count) / 3
          for (const a of [...Object.values(mesh.attributes), mesh.index])
            if (a?.array) buffers.add(a.array.buffer)
        })
        records[item.name] = [
          tris,
          Math.round([...buffers].reduce((a, b) => a + b.byteLength, 0) / 1024),
          count,
        ]
      }
      return records
    }
    const [id, degrees = '26', detail] = name.split('-')
    const o = list.find((o) => o.name === id)
    if (!o) throw Error('Missing ' + id)
    const center = o.userData.landmarkBounds.center
    const x = center.x,
      z = center.z
    const a = (Number(degrees) * Math.PI) / 180,
      d =
        detail === 'base'
          ? 10
          : detail === 'roof'
            ? 16
            : detail === 'all'
              ? 34
              : dist[id]
    g.placeOnCourse(x + Math.min(16, 0.74 * d), z - Math.min(21, d * 1.7), 0, 0)
    drive(56)
    const y = g.groundAt(x, z)
    const cx = x + Math.sin(a) * d,
      cz = z + Math.cos(a) * d
    const target =
      detail === 'base'
        ? y + 2
        : detail === 'roof'
          ? y + 17
          : Math.max(y + 0.5, center.y)
    camera.position.set(
      cx,
      Math.max(
        g.groundAt(cx, cz) + 1.1,
        detail === 'base' || detail === 'roof'
          ? target + 0.35
          : y + 0.26 * d + (id === 'watchtower' ? 4 : 0),
      ),
      cz,
    )
    camera.lookAt(x, target, z)
    camera.fov = 52
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld(true)
    return [x, y, z].map(Math.round)
  }
}
