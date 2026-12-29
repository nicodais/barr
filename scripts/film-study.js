// Render the same eight-second replay with arbitrary forward and backward
// seeks. Check the actual composition through the player-facing controls.
;() => {
  const g = game
  const panel = document.querySelector('.review')
  const $ = (s) => panel.querySelector(s)
  const clip = (name) => {
    const slider = $('input')
    slider.value = Number(name)
    slider.dispatchEvent(new Event('input'))
    drive(1)
  }
  let live, checkpoint
  const digest = () =>
    JSON.stringify([
      g.renderPos,
      g.renderQuat,
      g.terrain.surface.time,
      g.terrain.surface.marks.size,
      g.terrain.sand.uPatchArea.value.toArray(),
      g.terrain.sand.uTreadBox.value.toArray(),
    ])
  window.stage = (name) => {
    if (name === 'start') {
      light(0.777)
      drive(14)
      drive(65, 1)
      drive(16, 1, -0.63, 0, 0.55)
      drive(8, 0.9, 0.18)
      drive(58, 1)
      drive(41, 0.83, 0.117)
      drive(19, 0.87, 0.66, 0, 0.52)
      drive(28, 0.75, -0.29)
      if (g.highlights.duration < 5.25) throw Error('Need more recorded motion')
      live = digest()
      return [g.highlights.duration]
    }
    if (name === 'end') {
      $('.review-exit').click()
      drive(1)
      if (live !== digest() || g.highlights.active)
        throw Error('Live scene mismatch')
      return ['restored']
    }
    if (!g.highlights.active) {
      g.menu.toggle()
      drive(2)
      document.querySelector('.run-replay').click()
      drive(2)
      if (
        !g.highlights.active ||
        !['Film', 'سينما'].includes($('.review-camera').textContent)
      )
        throw Error('Missing Film camera')
    }
    const [at, type] = name.split('-')
    if (type?.startsWith('switch')) $('.review-camera').click()
    clip(at)
    const c = g.chase.camera,
      p = g.renderPos
    const state = g.highlights.state
    if (state.wheelIndex != null) {
      const idx = state.wheelIndex
      const wheel = g.view.wheels.length === 2 ? 1 : idx
      const hub = g.view.wheels[wheel].getWorldPosition(p.clone())
      const tag = $('.review-head span')
      if (
        !tag.offsetWidth ||
        !tag.textContent ||
        panel.scrollWidth > innerWidth + 1
      )
        throw Error('Missing wheel telemetry')
      const q = hub.clone().project(c)
      const info = [
        idx,
        state.wheelDepth,
        c.position.x,
        c.position.y,
        c.position.z,
        c.fov,
        q.x,
        q.y,
        hub.distanceTo(c.position),
      ].map((v) => (v === null ? null : +v.toFixed(4)))
      if (
        Math.abs(q.x) > 0.49 ||
        Math.abs(q.y) > 0.42 ||
        !Number.isFinite(q.z) ||
        q.z < 0 ||
        q.z > 1
      )
        throw Error('Hub lost ' + JSON.stringify(info))
      if (type === 'switch') checkpoint = JSON.stringify(info)
      if (type === 'return' && checkpoint !== JSON.stringify(info))
        throw Error('Different after rewind')
      return [$('.review-camera').textContent, tag.textContent, ...info]
    }
    const q = p.clone().project(c)
    const info = [
      c.position.x,
      c.position.y,
      c.position.z,
      c.fov,
      q.x,
      q.y,
      p.distanceTo(c.position),
    ].map((x) => +x.toFixed(3))
    if (
      Math.abs(q.x) > 0.68 ||
      Math.abs(q.y) > 0.56 ||
      !Number.isFinite(q.z) ||
      q.z < 0 ||
      q.z > 1
    )
      throw Error('Cut off ' + JSON.stringify(info))
    if (at === '500' && !type) checkpoint = JSON.stringify(info)
    if (type === 'rewind' && checkpoint !== JSON.stringify(info))
      throw Error('Different after rewind')
    return [$('.review-camera').textContent, ...info]
  }
}
