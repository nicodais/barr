// rally-study.py --mode 1 --region lahbab --mobile --capture --textures
//   --script scripts/bedrock-study.js --shots run,pair,approach,base,cut,above,second,flank,dawn
// The two ridges that overlap in the launch view are 149 m apart.
// Visit each separately so that we see its contacts at driving detail.
;() => {
  const g = game,
    c = g.chase.camera
  const capture = shoot
  const walls = []
  let draws, triangles
  g.rig.scene.traverse((o) => {
    if (o.name !== 'Weathered sandstone') return
    walls.push(o)
    const before = o.onBeforeRender
    o.onBeforeRender = function (...args) {
      before.apply(this, args)
      if (args[2] === c) {
        draws++
        triangles += o.geometry.drawRange.count / 3
      }
    }
  })
  function pick(x, z) {
    const wall = walls.find(
      (o) => Math.hypot(o.position.x - x, o.position.z - z) < 1,
    )
    if (!wall) throw Error('Missing ridge near ' + [x, z])
    return wall
  }
  const one = pick(-177, -684),
    two = pick(-188, -832)
  function locate(o, dx, dz) {
    g.placeOnCourse(o.position.x + dx, o.position.z + dz, 0, 0)
    drive(55)
  }
  function view(o, dx, dz, h, tx, tz, k, fov) {
    const { x, y, z } = o.position
    const floor = g.groundAt(x + dx, z + dz)
    c.position.set(x + dx, Math.max(y + h, floor + 1.7), z + dz)
    c.lookAt(x + tx, y + k, z + tz)
    c.fov = fov
    c.updateProjectionMatrix()
    c.updateMatrixWorld(true)
  }
  window.stage = async (name) => {
    if (name === 'run') {
      light(0.135)
      drive(12)
      light(0.56)
      drive(3)
      light(0.76)
      drive(78, 1)
    } else if (name === 'pair') view(one, 113, 249, 12, -16, -60, 6, 15)
    else if (name === 'approach') {
      locate(one, 6, 28)
      view(one, 20, 48, 7, 0, 0, 4, 43)
    } else if (name === 'base') view(one, -3, 23, 3, 2, 0, 5, 68)
    else if (name === 'cut') view(one, -36, -3, 7, 3, 0, 5, 45)
    else if (name === 'above') view(one, 13, 18, 64, 0, -4, 3, 49)
    else if (name === 'second') {
      locate(two, 12, 51)
      view(two, 69, 81, 14, 0, 0, 9, 38)
    } else if (name === 'flank') view(two, -18, 53, 10, 0, 0, 9, 53)
    else if (name === 'dawn') {
      light(0.21)
      drive(8)
      view(two, -96, -49, 35, 0, 0, 8, 41)
    } else throw Error(name)
    Desert.field(g)
    draws = triangles = 0
    const frame = await capture()
    window.shoot = async () => frame
    if (!draws || !triangles) throw Error('No visible rock draws at ' + name)
    return { draws, triangles, ...window.textureBudget() }
  }
}
