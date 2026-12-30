// Compare the same drive and close views of the distant desert on both APIs.
// rally-study.py --mobile --mode 1 --region liwa --capture --textures
//   --script scripts/erg-study.js --shots noon,dusk,day-0,dawn-72,dusk-115,night-240,launch,lip,flight,land
;() => {
  const g = game
  const camera = g.chase.camera
  const sea = g.rig.scene.getObjectByName('Erg')
  const geo = sea.geometry
  let anchor
  const counts = { triangles: 0, draws: 0 }
  const previous = sea.onBeforeRender
  sea.onBeforeRender = function (...args) {
    previous.apply(this, args)
    counts.triangles += geo.drawRange.count / 3
    counts.draws++
  }
  const capture = window.shoot
  const frames = {
    noon: [0.45, 22],
    dusk: [0.785, 6],
    launch: [0.741, 62, 1],
    lip: [0.741, 38, 1],
    flight: [0.741, 36, 1],
    land: [0.741, 28, 1],
  }
  const times = { dawn: 0.161, day: 0.45, dusk: 0.759, night: 0.936 }
  function restore() {
    if (!anchor) return
    camera.position.copy(anchor.position)
    camera.quaternion.copy(anchor.quaternion)
    camera.fov = anchor.fov
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld(true)
  }
  window.stage = async (name) => {
    const [hour, bearing, zoom] = name.split('-')
    restore()
    if (bearing != null) {
      light(times[hour])
      drive(2)
      const a = (Number(bearing) * Math.PI) / 180,
        p = g.renderPos
      camera.position.set(p.x, p.y + 14, p.z)
      camera.lookAt(
        p.x + Math.sin(a) * 700,
        camera.position.y - 45,
        p.z + Math.cos(a) * 700,
      )
      camera.fov = Number(zoom) || 16
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld(true)
    } else if (frames[name]) {
      const [sun, n, power] = frames[name]
      light(sun)
      drive(n, power)
      anchor = camera.clone()
    } else throw Error(name)
    g.chase.reducedMotion = true
    counts.triangles = counts.draws = 0
    const result = await capture()
    window.shoot = async () => result
    if (
      counts.draws !== 1 ||
      counts.triangles <= 0 ||
      counts.triangles > geo.index.count / 3
    )
      throw Error('Check horizon batch')
    const bytes = [geo.index, ...Object.values(geo.attributes)].reduce(
      (v, a) => v + a.array.byteLength,
      0,
    )
    return {
      ...counts,
      bytes,
      height: +camera.position.y.toFixed(3),
      ...window.textureBudget?.(),
    }
  }
}
