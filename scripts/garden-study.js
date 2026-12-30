// Real orchard meshes, clipped and shaded with the driving camera.
// rally-study.py --mobile --mode 3 --region liwa --script scripts/garden-study.js
//   --shots garden,canal,water,roots,plot,dates,far,side,away --capture
;() => {
  const g = game,
    c = g.chase.camera
  const pool = g.rig.scene.getObjectByName('Oasis pool')
  const site = pool.parent
  const [x, z] = g.settings.region === 'liwa' ? [190, -580] : [-180, 330]
  g.placeOnCourse(x + 12, z - 14, 0, 0)
  light(0.72)
  drive(30)
  const y = g.groundAt(x, z)
  const positions = {
    shade: [-6, 5, -12, 1, .6, 1, 61, .53],
    east: [16, 1.7, 2, 0, 2.4, 0, 53, .65],
    bed: [-7.4, 2.8, -6.3,-6.2,.65,-3.4,58,.34],
    garden: [14, 5.7, 21, 0, 3.6, 1, 44],
    canal: [-1.1, 1.59, 14.2, -1.3, 0.35, 7.8, 56],
    water: [1.6, 1.49, -1.05, 0.6, 0.19, 3.5, 49],
    roots: [-11, 1.71, 0.3, -4.1, 1.5, 2, 55],
    plot: [-5, 20, 8, 0, 0, 1, 44],
    dates: [-6, 4.7, 12, -0.2, 7.1, 6.2, 39],
    far: [44, 5, 76, 0, 4, 0, 35],
    side: [3.4, 1.65, 17, 18, 1.85, 4, 60],
    away: [0.8, 1.72, 11, 1.4, 1.6, 19, 58],
    dusk: [-17, 2.5, -12, 0, 3, 0.4, 46, 0.775],
    overhead: [4, 14, -10, 0.4, 1, 2, 49, 0.41],
    sunset: [1.3, 1.38, -1.1, 0.1, 0.23, 4, 48, 0.761],
  }
  const capture = window.shoot
  let active
  const meshes = []
  let bytes = 0,
    triangles = 0
  site.traverse((o) => {
    if (!o.geometry) return
    const geo = o.geometry
    for (const a of [geo.index, ...Object.values(geo.attributes)])
      bytes += a?.array.byteLength || 0
    triangles += geo.index.count / 3
    meshes.push([o.name, geo.index.count / 3])
    const old = o.onBeforeRender
    o.onBeforeRender = function (r, s, eye, ...rest) {
      old.call(this, r, s, eye, ...rest)
      const key = eye === c ? 'main' : 'mirror'
      active[key] += Math.min(geo.index.count, geo.drawRange.count) / 3
      active[key + 'Draws']++
    }
  })
  window.stage = async (name) => {
    const [u, h, v, tx, ty, tz, fov, time = 0.72] = positions[name]
    light(time)
    drive(2)
    c.position.set(x + u, y + h, z + v)
    c.lookAt(x + tx, y + ty, z + tz)
    c.fov = fov
    c.updateProjectionMatrix()
    c.updateMatrixWorld(true)
    active = { main: 0, mirror: 0, mainDraws: 0, mirrorDraws: 0 }
    const frame = await capture()
    window.shoot = async () => frame
    if (name === 'garden')
      Object.assign(active, {
        meshes,
        bytes,
        triangles,
        grade: [
          [-3, 0],
          [3, 0],
          [0, 3.2],
          [0, 5.4],
          [-1.28, 6],
          [-1.28, 13],
        ].map(([a, b]) => +(g.groundAt(x + a, z + b) - y).toFixed(3)),
      })
    return { ...active, ...window.textureBudget?.() }
  }
}
