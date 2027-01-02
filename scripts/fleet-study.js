// rally-study.py --mobile --mode 3 --lite --script scripts/fleet-study.js --shots compare
// Compare trajectory.json against the frozen root. Hash the actual geometry
// on the game objects, including face order, normals and alloy vertex paint.
;() => {
  async function digest(attribute) {
    if (!attribute) return null
    const bytes = await crypto.subtle.digest('SHA-256', attribute.array)
    return [
      attribute.array.constructor.name,
      attribute.itemSize,
      attribute.count,
      Array.from(new Uint8Array(bytes), (b) =>
        b.toString(16).padStart(2, '0'),
      ).join(''),
    ]
  }
  window.stage = async (name) => {
    if (name === 'day' || name === 'night') {
      const night = name === 'night'
      const group = night ? game.convoys : game.dayTraffic
      light(night ? 0 : 0.42)
      drive(4)
      const actor = group.impacts.actors.find(
        (a) => a.active && Math.hypot(a.x, a.z) < 685,
      )
      if (!actor) throw Error('No traffic in range')
      const dx = Math.sin(actor.yaw),
        dz = Math.cos(actor.yaw)
      game.placeOnCourse(actor.x - dx * 18, actor.z - dz * 18, actor.yaw, 0)
      drive(20)
      const a = group.impacts.actors[actor.id]
      const camera = game.chase.camera
      const x = a.x + dx * 4 + dz * 5,
        z = a.z + dz * 4 - dx * 5
      camera.position.set(x, Math.max(game.groundAt(x, z) + 1.35, a.y + 0.7), z)
      camera.lookAt(a.x, a.y, a.z)
      camera.fov = 38
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      return { id: a.id, x: a.x, y: a.y, z: a.z }
    }
    if (name === 'driver') {
      const shapes = new Set()
      game.view.root.traverse((o) => {
        if (o.isMesh) shapes.add(o.geometry)
      })
      let colors = 0
      for (const g of shapes) {
        const { position, normal, color } = g.attributes
        if (color) colors += color.count
        logbook.push([
          await digest(position),
          await digest(normal),
          await digest(color),
          await digest(g.index),
        ])
      }
      if (!colors) throw Error('Missing vehicle colors')
      return { geometries: shapes.size, colors }
    }
    const parts = new Set(),
      paints = new Set()
    let bytes = 0
    const buffers = new Set()
    for (const fleet of [game.convoys, game.dayTraffic]) {
      for (const { batches, view } of fleet.bodies.variants) {
        const corners = new Set()
        for (const { mesh, wheel, base } of batches) {
          if (parts.has(mesh)) throw Error('Shared instance state')
          parts.add(mesh)
          const g = mesh.geometry,
            m = mesh.material
          paints.add(m)
          if (wheel >= 0) corners.add(wheel)
          const attrs = {}
          for (const [key, attr] of Object.entries(g.attributes)) {
            attrs[key] = await digest(attr)
            buffers.add(attr.array)
            bytes += attr.array.byteLength
          }
          if (g.index) buffers.add(g.index.array)
          bytes += g.index?.array.byteLength || 0
          logbook.push({
            height: view.rideHeight,
            wheel,
            matrix: base.toArray(),
            color: m.color.toArray(),
            emissive: m.emissive?.toArray(),
            type: m.type,
            metal: m.metalness,
            rough: m.roughness,
            tint: m.vertexColors,
            transparent: m.transparent,
            opacity: m.opacity,
            shadows: [mesh.castShadow, mesh.receiveShadow],
            capacity: mesh.instanceMatrix.count,
            attrs,
            index: await digest(g.index),
          })
        }
        if (corners.size !== 4) throw Error('Missing wheel')
      }
    }
    return {
      parts: parts.size,
      paints: paints.size,
      bytes,
      unique: [...buffers].reduce((n, a) => n + a.byteLength, 0),
    }
  }
}
