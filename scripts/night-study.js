// Same terrain, tyre trajectory, three stages of evening light.
;() => {
  const g = game,
    c = g.chase.camera
  let active = ''
  const clock = {
    day: 0.42,
    low: 0.804,
    dusk: 0.912,
    late: 0.973,
    night: 0,
    early: 0.025,
  }
  const views = {
    flight: [14, 15, -23, 0, -1, 3, 62],
    high: [0.28, 4.9, 1.5, 0, -1.16, 6.21, 68],
    rear: [-0.64, 0.57, -6.4, 0, -0.32, -1.22, 47],
    side: [5.68, -0.1, -4.91, 0.62, -0.38, -0.36, 57],
    chase: [0, 1.98, -7.62, 0, 0.34, 1.26, 58],
    gaze: [1.5, 0.21, -6.12, 0, 1.38, 0.7, 59],
    face: [-4, 0.64, 10.86, -0.22, 0.25, 1.4, 42],
    beam: [2.1, 0.27, 13.95, -0.28, 0.15, 0.66, 40],
    roof: [-0.22, 1.36, -0.64, 0, 1.53, 7.3, 59],
  }
  const fmt = (a) => a.map((i) => +i.toFixed(3))
  window.stage = async (name) => {
    restoreCamera()
    const [hour, angle] = name.split('-')
    if (!active) {
      if (g.sprint?.pack?.racing) await g.sprint.pack.ready
      light(clock[hour])
      drive(112, 0)
    }
    if (active !== hour) {
      light(clock[hour])
      drive(4, 0)
      if (g.timeOfDay.state.night > 0.36 && g.starlight) {
        const plate = await g.starlight()
        if (plate?.image?.width !== 896) throw Error('Night dome missing')
      }
      active = hour
    }
    if (angle === 'drive') drive(59, 0.96)
    if (angle === 'drift') drive(27, 0.98, 0.58, 0, 0.77)
    if (angle === 'moon' || angle === 'belt') {
      const v = g.sunDir,
        eye = g.renderPos.clone().addScalar(4)
      const ray = v.clone()
      if (angle === 'belt') {
        ray.x = v.z
        ray.z = -v.x
        ray.y = 0.42
      }
      pose(0, 2, -1)
      c.position.copy(eye)
      c.lookAt(eye.add(ray))
      c.fov = angle === 'belt' ? 73 : 55
      c.updateProjectionMatrix()
      c.updateMatrixWorld()
    } else if (views[angle]) pose(...views[angle])
    inspectFrame(() => {})
    const sun = g.rig.sun,
      m = g.terrain.sand.uVeilScale
    if (m && g.timeOfDay.state.night > 0.5 && m.value !== 0)
      throw Error('Unwanted dust shadow')
    return {
      time: g.timeOfDay.time,
      night: +g.timeOfDay.state.night.toFixed(3),
      sun: fmt([...g.sunDir.toArray(), sun.intensity]),
      lamp: fmt([g.headlights.intensity]),
      sky: fmt(g.rig.fog.color.toArray()),
    }
  }
}
