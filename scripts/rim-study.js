// rally-study.py --mode 3 --region fossilrock --mobile --capture --textures
//   --script scripts/rim-study.js --shots fossilrock,liwa,badayer,lahbab
// Independently walk the full mesh against game ground and locate the
// surface crossing along each joint. Include both sides of tilted beds.
;() => {
  const g = game,
    cam = g.chase.camera
  const q = g.curPos.clone(),
    a = q.clone(),
    b = q.clone()
  const capture = shoot
  function check(peak, rim, errors) {
    const p = peak.geometry.attributes.position
    const stride = rim.length / 2
    const crown = p.count - 1 - 4 * stride
    let missing = 0,
      folds = 0,
      lowerGap = 0
    function point(target, index) {
      target.fromBufferAttribute(p, index).applyMatrix4(peak.matrix)
      return target.y - g.groundAt(target.x, target.z)
    }
    for (let k = 0; k < stride - 1; k++) {
      if (point(a, k) > 0) lowerGap++
      let found = false
      for (let i = k + stride; i < p.count - 1; i += stride) {
        if (i < crown && p.getY(i) <= p.getY(i - stride)) folds++
        if (found) continue
        if (point(b, i) < 0) {
          a.copy(b)
          continue
        }
        // The static shadow rim uses a cheap estimate in production.
        // Resolve the actual contact down to a fraction of a texel here.
        for (let j = 0; j < 10; j++) {
          q.lerpVectors(a, b, 0.5)
          if (q.y >= g.groundAt(q.x, q.z)) b.copy(q)
          else a.copy(q)
        }
        errors.push(Math.hypot(q.x - rim[2 * k], q.z - rim[2 * k + 1]))
        found = true
      }
      if (!found) missing++
    }
    return { folds, lowerGap, missing }
  }
  window.stage = async (region) => {
    if (region !== g.settings.region) await g.changeRegion(region, true)
    light(0.33)
    drive(30)
    const errors = [],
      walls = []
    let rocks = 0,
      floating = 0,
      maxGap = 0,
      triangles = 0
    const matrix = cam.matrix.clone()
    const hooks = []
    function monitor(o, inspect) {
      const before = o.onBeforeRender
      o.onBeforeRender = function (...args) {
        before.apply(this, args)
        if (args[2] === cam) inspect()
      }
      hooks.push(() => {
        o.onBeforeRender = before
      })
    }
    let folds = 0,
      missing = 0,
      gaps = 0,
      bytes = 0
    g.rig.scene.traverse((o) => {
      if (o.isInstancedMesh && o.name.startsWith('Outcrop '))
        monitor(o, () => {
          const vertices = o.geometry.attributes.position
          for (let i = 0; i < o.count; i++) {
            o.getMatrixAt(i, matrix)
            let gap = Infinity
            for (let j = 0; j < vertices.count; j++) {
              q.fromBufferAttribute(vertices, j).applyMatrix4(matrix)
              gap = Math.min(gap, q.y - Desert.trafficHeight(q.x, q.z))
              if (gap <= 0) break
            }
            rocks++
            if (gap > 0.01) floating++
            maxGap = Math.max(gap, maxGap)
          }
        })
      if (o.name !== 'Weathered sandstone') return
      monitor(o, () => {
        triangles += o.geometry.drawRange.count / 3
      })
      const { rim } = g.terrain.peaks[walls.length]
      const result = check(o, rim, errors)
      folds += result.folds
      gaps += result.lowerGap
      missing += result.missing
      for (const a of Object.values(o.geometry.attributes))
        bytes += a.array.byteLength
      walls.push(o)
    })
    if (!errors.length || walls.length !== g.terrain.peaks.length)
      throw Error('Missing formations')
    const wall = walls.reduce((a, b) =>
      a.position.distanceToSquared(g.curPos) <
      b.position.distanceToSquared(g.curPos)
        ? a
        : b,
    )
    const { x, y, z } = wall.position
    g.placeOnCourse(x + 51, z + 54, 0, 0)
    drive(56)
    cam.position.set(
      x + 58,
      Math.max(y + 21, g.groundAt(x + 58, z + 58) + 14),
      z + 58,
    )
    cam.lookAt(x, y + 9, z)
    cam.fov = 43
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld(true)
    Desert.field(g)
    const frame = await capture()
    for (const release of hooks) release()
    window.shoot = async () => frame
    errors.sort((a, b) => a - b)
    const error = (t) => +errors[Math.floor(t * (errors.length - 1))].toFixed(3)
    return {
      walls: walls.length,
      bytes,
      triangles,
      rocks,
      floating,
      maxGap: +maxGap.toFixed(3),
      crossings: errors.length,
      folds,
      gaps,
      missing,
      median: error(0.5),
      p95: error(0.95),
      max: error(1),
      outside: errors.filter((v) => v > 1).length,
      center: [Math.round(x), Math.round(z)],
    }
  }
}
