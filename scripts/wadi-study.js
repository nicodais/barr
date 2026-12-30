// rally-study.py --mobile --mode 4 --region wadi --script scripts/wadi-study.js
// --capture --shots run,bend,bank,rim,turn
// The first view uses the driver's actual camera. Then inspect the rock
// faces from the lane in each of the four quarters of the wash.
;() => {
  const g = game,
    c = g.chase.camera,
    wash = Desert.wadi,
    capture = shoot
  const geometry = new Set()
  const point = c.position.clone()
  const matrix = c.matrix.clone()
  let clearance = Infinity,
    buried = Infinity,
    stones,
    floating,
    maxGap
  let draws,
    triangles,
    bytes = 0,
    count = 0
  g.rig.scene.traverse((o) => {
    if (o.isInstancedMesh && o.name.startsWith('Outcrop ')) {
      const before = o.onBeforeRender
      o.onBeforeRender = function (...args) {
        before.apply(this, args)
        if (args[2] !== c) return
        const positions = o.geometry.attributes.position
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, matrix)
          let lowest = Infinity
          for (let j = 0; j < positions.count; j++) {
            point.fromBufferAttribute(positions, j).applyMatrix4(matrix)
            const floor = Desert.trafficHeight(point.x, point.z)
            lowest = Math.min(lowest, point.y - floor)
            if (lowest < 0) break
          }
          stones++
          if (lowest > 0.01) floating++
          maxGap = Math.max(maxGap, lowest)
        }
      }
    }
    if (o.name !== 'Weathered sandstone') return
    const columns = g.terrain.peaks[count].rim.length / 2
    const { position } = o.geometry.attributes
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(o.matrix)
      clearance = Math.min(clearance, Math.abs(wash.side(point.x, point.z)))
      if (i < columns)
        buried = Math.min(buried, g.groundAt(point.x, point.z) - point.y)
    }
    count++
    for (const a of [
      o.geometry.index,
      ...Object.values(o.geometry.attributes),
    ]) {
      if (geometry.has(a.array.buffer)) continue
      geometry.add(a.array.buffer)
      bytes += a.array.byteLength
    }
    const before = o.onBeforeRender
    o.onBeforeRender = function (...args) {
      before.apply(this, args)
      if (args[2] === c) {
        draws++
        triangles += o.geometry.drawRange.count / 3
      }
    }
  })
  if (count !== 48 || !wash) throw Error('Missing Wadi walls')
  if (!(clearance > 20 && buried > 0))
    throw Error('Wall clearance or footing ' + [clearance, buried])
  const views = {
    bend: [62, 57, 27, 48],
    bank: [351, 22, -41, 54],
    rim: [686, 58, 31, 52],
    turn: [1087, 81, -28, 65],
  }
  window.stage = async (name) => {
    if (name === 'run') {
      light(0.135)
      drive(12)
      light(0.56)
      drive(3)
      light(0.76)
      drive(78, 1)
    } else {
      const [s, forward, side, fov] = views[name]
      const eye = wash.point(s)
      const target = wash.point(s + forward, side)
      c.position.set(eye.x, g.groundAt(eye.x, eye.z) + 3.2, eye.z)
      c.lookAt(target.x, g.groundAt(target.x, target.z) + 5, target.z)
      c.fov = fov
      c.updateProjectionMatrix()
      c.updateMatrixWorld(true)
    }
    Desert.field(g)
    draws = triangles = stones = floating = maxGap = 0
    const frame = await capture()
    window.shoot = async () => frame
    if (!draws || !triangles) throw Error('Missing rock draws at ' + name)
    return { draws, triangles, bytes, clearance, buried, stones, floating, maxGap }
  }
}
