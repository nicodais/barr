// rally-study.py --mobile --mode 3 --region liwa (or fossilrock)
// --script scripts/falaj-study.js --shots channel,lift,cap,access
;() => {
  const g = game,
    camera = g.chase.camera
  const p = g.regionPois().find((o) => o.id === 'falaj')
  if (!p) throw Error('Select Liwa or Fossil Rock')
  const c = Math.cos(0.5),
    s = Math.sin(0.5)
  function point(u, h, v) {
    const x = p.x + u * c + v * s,
      z = p.z + v * c - u * s
    return [x, g.groundAt(x, z) + h, z]
  }
  const [x, , z] = point(14, 0, -4)
  g.placeOnCourse(x, z, 0, 0)
  light(0.703)
  drive(44)
  const site = g.worldProps.children
    .filter((o) => o.visible)
    .flatMap((o) => o.children)
    .find((o) => o.name === 'falaj')
  const views = {
    channel: [-15, 9, -19, 0, 0.6, -1],
    lift: [-3.7, 2.55, -5.8, 0, 1.3, -1.5],
    cap: [2.4, 3.1, -12.7, 0, 0.65, -9.2],
    access: [-1.7, 1.9, 11.4, 0, 0.75, 6.4],
  }
  window.stage = (name) => {
    const view = views[name]
    camera.position.set(...point(...view))
    camera.lookAt(...point(...view.slice(3)))
    camera.fov = 48
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld(true)
    return site.children.map((m) => {
      const a = m.geometry
      return [
        m.name,
        a.index.count / 3,
        [a.index, ...Object.values(a.attributes)].reduce(
          (n, v) => n + v.array.byteLength,
          0,
        ),
      ]
    })
  }
}
