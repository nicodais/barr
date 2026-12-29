;() => {
  const g = game
  const p = g.regionPois().find((o) => o.id === 'ghaf')
  if (!p) throw Error('Choose a desert with ghaf')
  const camera = g.chase.camera
  const tree = g.worldProps.children
    .filter((o) => o.visible)
    .flatMap((o) => o.children)
    .find((o) => o.name === 'ghaf')
  if (!tree?.chooseDetail) throw Error('Ghaf not prepared')
  const terrain = (x, z) => g.groundAt(x, z)
  const y = terrain(p.x, p.z)
  const aim = camera.position.clone().set(p.x, y + 2.5, p.z)
  // Pick the lowest clear bearing on the same hillside.
  let level = 1000,
    x,
    z
  for (let i = 0; i < 16; i++) {
    const u = Math.sin(i * 0.3927),
      v = Math.cos(i * 0.3927)
    let grade = 0
    for (let a = 3; a < 86; a += 3)
      grade = Math.max(grade, (terrain(p.x + u * a, p.z + v * a) - y) / a)
    if (grade < level) {
      level = grade
      x = u
      z = v
    }
  }
  light(0.688)
  drive(22)
  window.stage = (name) => {
    const distance = Number(name)
    camera.position.copy(aim)
    camera.position.x += distance * x
    camera.position.z += distance * z
    camera.position.y += distance * (level + 0.05)
    camera.lookAt(aim)
    camera.fov = distance > 35 ? 12 : 43
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    tree.chooseDetail(camera.position)
    const visible = tree.children.filter((o) => o.visible)
    const cost = visible.reduce(
      (n, m) =>
        n + (m.geometry.index ?? m.geometry.attributes.position).count / 3,
      0,
    )
    if (
      visible.length !== 2 ||
      ((distance > 61 || distance < 49) && distance > 61 !== cost < 22000)
    )
      throw Error('Unbounded tree geometry')
    return [p.x, p.z, y, level, cost]
  }
}
