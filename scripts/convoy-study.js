// rally-study.py --mode 3 --region liwa --mobile --script scripts/convoy-study.js --shots loop
// Inspect the real instanced wheel matrices and collision actors against the
// currently streamed triangles, including the coarse ring beyond 448 m.
;() => {
  const g = game
  window.stage = () => {
    const tiles = new Map()
    g.terrain.distant.sample((p, cx, cz, k, n) =>
      tiles.set(cx + ',' + cz, { p, k, n }),
    )
    for (const { cx, cz, mesh } of g.terrain.chunks.values()) {
      if (!mesh) continue
      const geo = mesh.geometry
      tiles.set(cx + ',' + cz, {
        p: geo.attributes.position.array,
        k: 0,
        n: geo.userData.resolution + 1,
      })
    }
    function ground(x, z) {
      const cx = Math.floor(x / 128),
        cz = Math.floor(z / 128)
      const q = tiles.get(cx + ',' + cz)
      if (!q) return NaN
      const { p, k, n } = q
      const u = (x / 128 - cx) * (n - 1),
        v = (z / 128 - cz) * (n - 1)
      const i = Math.floor(u),
        j = Math.floor(v),
        a = u - i,
        b = v - j
      const base = k + (i * n + j) * 3 + 1
      return (
        p[base] * (1 - Math.max(a, b)) +
        p[base + 3 * (a > b ? n : 1)] * Math.abs(a - b) +
        p[base + 3 * (n + 1)] * Math.min(a, b)
      )
    }
    const v = g.curPos.clone(),
      wheel = g.view.root.matrix.clone()
    const report = {}
    for (const night of [false, true]) {
      let worst = 0,
        severe = 0,
        contacts = 0,
        misaligned = 0,
        worstAbove = 0
      const fleet = night ? g.convoys : g.dayTraffic
      const old = fleet.routes
      fleet.setRoutes(3)
      const start = fleet.t
      for (let frame = 0; frame < 480; frame++) {
        fleet.t = frame * 0.25
        fleet.update(
          0,
          Number(night),
          g.chase.camera.position,
          g.timeOfDay.state.sunColor,
          0,
        )
        for (const a of fleet.impacts.actors) {
          if (!a.active) continue
          const { position, rotation } = fleet.impacts.latest.get(a.id)
          const variant = fleet.bodies.variants[a.id % 2]
          v.set(0, 1.15, 0).applyQuaternion(rotation).add(position)
          if (Math.hypot(a.x - v.x, a.y - v.y, a.z - v.z) > 0.001) misaligned++
          for (let id = 0; id < 4; id++) {
            const batch = variant.batches.find((b) => b.wheel === id)
            batch.mesh.getMatrixAt(Math.floor(a.id / 2), wheel)
            v.set(0, -0.42, 0).applyQuaternion(rotation)
            const m = wheel.elements
            v.x += m[12]
            v.y += m[13]
            v.z += m[14]
            const floor = ground(v.x, v.z)
            if (!Number.isFinite(floor)) continue
            contacts++
            const error = floor - v.y
            worst = Math.max(worst, error)
            worstAbove = Math.max(worstAbove, -error)
            if (error > 0.08) severe++
          }
        }
      }
      fleet.t = start
      fleet.setRoutes(old)
      report[night ? 'night' : 'day'] = {
        contacts,
        worst,
        worstAbove,
        severe,
        misaligned,
      }
      if (contacts < 1000 || misaligned || (Desert.seatConvoy && severe))
        throw Error(JSON.stringify(report))
    }
    return report
  }
}
