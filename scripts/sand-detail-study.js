// rally-study.py --mobile --mode 3 --region fossilrock --textures --capture
//   --script scripts/sand-detail-study.js --shots park,hold,root,side,run,slip,print,grade
// Work from the actual seed positions, lighting, terrain, and draw buffers.
;() => {
  const g = game
  const camera = g.chase.camera
  const draw = shoot
  const cover = g.rig.scene.getObjectByName('Desert fieldwork')
  let target, anchor, totals
  for (const name of ['grass', 'seed', 'Survey · grass']) {
    const mesh = g.rig.scene.getObjectByName(name)
    const before = mesh.onBeforeRender
    mesh.onBeforeRender = function (...args) {
      before.apply(this, args)
      if (!totals) return
      totals.stands += mesh.count
      totals.triangles += (mesh.geometry.index.count * mesh.count) / 3
      totals.draws++
    }
  }

  function pick() {
    // A seed tuft clear of the vehicle. Choose by world position only,
    // so a change to the leaf mesh or its screen bounds cannot move us.
    const group = cover.getObjectByName('seed')
    const m = group.instanceMatrix.array
    let distance = Infinity
    const at = g.renderPos.clone()
    for (let i = 0; i < group.count; i++) {
      const j = i * 16
      at.set(m[j + 12], m[j + 13], m[j + 14])
      const d = at.distanceToSquared(g.renderPos)
      if (
        d > 16 &&
        d < distance &&
        Math.hypot(m[j], m[j + 1], m[j + 2]) > 0.32
      ) {
        target = at.clone()
        distance = d
      }
    }
    if (!target) throw Error('Missing grass in this view')
  }
  function look(side) {
    const x = target.x + (side ? 1.27 : -0.82)
    const z = target.z + (side ? -0.97 : -1.56)
    camera.position.set(
      x,
      Math.max(target.y + (side ? 0.36 : 0.72), g.groundAt(x, z) + 0.28),
      z,
    )
    camera.lookAt(target.x, target.y + 0.17, target.z)
    camera.fov = 49
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld(true)
  }
  function fixed() {
    camera.position.copy(anchor.position)
    camera.quaternion.copy(anchor.quaternion)
    camera.fov = anchor.fov
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld(true)
  }
  window.stage = async (name) => {
    if (name === 'park') {
      light(0.445)
      drive(24)
      anchor = camera.clone()
      pick()
    } else if (name === 'hold') {
      drive(68)
      fixed()
      if (
        g.terrain.sand.uStormLift.value ||
        g.rig.scene.getObjectByName('Wind and tyre transport').visible
      )
        throw Error('Unexpected wind at idle')
    } else if (name === 'root' || name === 'side') {
      look(name === 'side')
    } else if (name === 'run') {
      fixed()
      light(0.727)
      drive(85, 1)
    } else if (name === 'slip') {
      drive(17, 1, 0.73, 0, 0.44)
    } else if (name === 'print') {
      pose(-1.5, 0.27, -5.21, -0.36, -0.76, -3.52, 52)
    } else if (name === 'grade') {
      restoreCamera()
      drive(88, 1)
    } else throw Error(name)
    Desert.field(g)
    totals = { stands: 0, triangles: 0, draws: 0 }
    const image = await draw()
    window.shoot = async () => image
    const sample = {
      ...totals,
      ...window.textureBudget?.(),
      target: target.toArray().map((v) => +v.toFixed(3)),
      marks: g.terrain.surface.marks.size,
    }
    totals = null
    return sample
  }
}
