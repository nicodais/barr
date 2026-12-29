// Reproduce a pinned vehicle with a physical Rapier obstacle. Only the
// obstacle is synthetic. Touch reset must move to an earlier safe piece of
// trail, face away from the obstacle and permit immediate throttle again.
;() => {
  const g = game,
    c = g.vehicle,
    button = g.input.touch.topLeft.querySelector(
      '.touch-chip:not(.touch-chip-icon)',
    )
  let blocked, back, block
  window.stage = (name) => {
    if (name === 'run') {
      light(0.777)
      drive(37)
      drive(54, 0.71)
      const z = g.curPos.z + 5
      const x = g.curPos.x
      block = g.world.createCollider(
        c.rapier.ColliderDesc.cuboid(18, 8, 0.95)
          .setTranslation(x, g.groundAt(x, z), z)
          .setFriction(0.38),
      )
      return [x, z]
    }
    if (name === 'stop') {
      drive(112, 0.8)
      blocked = g.curPos.clone()
      if (!button.classList.contains('pull-free'))
        throw Error(
          'No recovery prompt ' + JSON.stringify([blocked, c.telemetry]),
        )
      return [blocked.toArray(), button.getBoundingClientRect().toJSON()]
    }
    if (name === 'back') {
      button.click()
      drive(20)
      back = g.curPos.clone()
      const dist = blocked.distanceTo(back)
      if (
        !(dist > 7.5 && dist < 27.5) ||
        button.classList.contains('pull-free')
      )
        throw Error('Failed to retreat ' + dist)
      return [back.toArray(), dist, g.forward.toArray()]
    }
    if (name === 'free') {
      drive(40, 0.85)
      const newDist = blocked.distanceTo(g.curPos)
      if (newDist < blocked.distanceTo(back) + 2 || c.telemetry.speedKph < 13)
        throw Error('Reset still facing rock')
      g.world.removeCollider(block, false)
      return [newDist, c.telemetry.speedKph]
    }
  }
}
