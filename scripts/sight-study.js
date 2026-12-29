;() => {
  const g = game,
    c = g.chase.camera,
    sim = Desert.sim
  const clear = () => {
    const anchor = g.renderPos.clone()
    anchor.y += 0.17
    const ray = c.position.clone().sub(anchor)
    const hit = g.world.castRay(
      new sim.Ray(anchor, ray.clone().normalize()),
      ray.length(),
      true,
      0,
      undefined,
      undefined,
      g.vehicle.body,
    )
    return [
      g.curPos.x,
      g.curPos.y,
      g.curPos.z,
      c.position.x,
      c.position.y,
      c.position.z,
      ray.length(),
      hit?.timeOfImpact || 0,
    ].map((x) => +x.toFixed(2))
  }
  window.stage = (name) => {
    if (name === 'wall') {
      light(0.739)
      drive(19)
      drive(58, 1)
      drive(18, 1, 0.67, 0, 0.52)
      drive(21, 0.7, -0.55, 0, 0.47)
      drive(25, 0.92)
      drive(68, 0.85)
      drive(140, 1)
    }
    if (name === 'clear') drive(19, 0, 0, 1)
    if (name === 'reset') {
      g.restartRun(true)
      drive(30)
    }
    return clear()
  }
}
