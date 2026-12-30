// scripts/rally-study.py --mobile --phone-profile --quality auto --size 800x390
//   --dpr 2 --capture --textures --script scripts/outcrop-study.js
//   --mode 3 --region lahbab --shots entry,stop,face,wide,lee,foot,high,sun
//   --mode 4 --region wadi --shots start,launch,crest,turn,side,look,high
;() => {
  const g = game,
    c = g.chase.camera,
    snap = shoot
  let stats
  const seen = new Set()
  let bytes = 0
  g.rig.scene.traverse((o) => {
    const cliff = o.name === 'Weathered sandstone'
    if (!o.isMesh || !(cliff || o.name.startsWith('Outcrop '))) return
    const geo = o.geometry
    for (const attr of [geo.index, ...Object.values(geo.attributes)]) {
      const data = attr.array.buffer
      if (seen.has(data)) continue
      seen.add(data)
      bytes += data.byteLength
    }
    const before = o.onBeforeRender
    o.onBeforeRender = function (...args) {
      before.apply(this, args)
      if (!stats) return
      const faces = Math.min(geo.drawRange.count, geo.index.count) / 3
      stats[cliff ? 'walls' : 'rocks'] +=
        faces * (o.isInstancedMesh ? o.count : 1)
      if (cliff && geo.drawRange.start > 0) stats.distant++
      stats.draws++
    }
  })
  const aim = (a, b, h, u, v, k, fov) => {
    c.position.set(-282 + a, 28 + h, 756 + b)
    c.lookAt(-282 + u, 28 + k, 756 + v)
    c.fov = fov
    c.updateProjectionMatrix()
    c.updateMatrixWorld(true)
  }
  function lahbab(name) {
    if (name === 'entry') {
      light(0.76)
      g.placeOnCourse(-243, 760, -Math.PI / 2, -0.34)
      drive(48, 1)
    } else if (name === 'stop') {
      drive(192, 1)
      if (
        Math.hypot(g.curPos.x + 277, g.curPos.z - 757) > 1 ||
        g.vehicle.telemetry.speed > 1
      )
        throw Error('Rock contact changed')
    } else if (name === 'face') aim(9, 4, 4, 1, 1, 2.4, 55)
    else if (name === 'wide') aim(25, 15, 17, -4, -4, 6, 54)
    else if (name === 'lee') aim(-7, 14, 8, -2, -2, 3, 50)
    else if (name === 'foot') aim(2, 7, 1.35, 2, -2, 2, 58)
    else if (name === 'high') aim(1, 3, 42, 0, 0, 1, 52)
    else if (name === 'sun') {
      light(0.45)
      drive(10)
      aim(8, 3, 5, 0, 2, 2.6, 56)
    } else throw Error(name)
  }
  function wadi(name) {
    if (name === 'start') {
      light(0.777)
      drive(24)
    } else if (name === 'launch') drive(95, 1)
    else if (name === 'crest') drive(89, 1)
    else if (name === 'turn') drive(60, 0.8, 0.42, 0, 0.15)
    else if (name === 'side') orbit(2, 3, 9, 0, 1, -4, 63)
    else if (name === 'look') orbit(0, 12, -8, 0, 8, 12, 65)
    else if (name === 'high') orbit(13, 45, -14, -3, 11, -9, 49)
    else throw Error(name)
  }
  window.stage = async (name) => {
    if (Desert.wadi) wadi(name)
    else lahbab(name)
    // Re-evaluate visibility even on a paused camera orbit.
    Desert.field(g)
    stats = { walls: 0, rocks: 0, draws: 0, distant: 0, bytes }
    const result = await snap()
    window.shoot = async () => result
    if (!stats.draws || !bytes) throw Error('No sandstone visible')
    const sample = {
      ...stats,
      ...window.textureBudget?.(),
      car: logbook.at(-1),
    }
    stats = null
    return sample
  }
}
