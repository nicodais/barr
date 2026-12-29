// Check all three opponents from the player's seat and the replay camera.
;() => {
  const g = game,
    r = g.rig.renderer
  const pack = g.sprint.pack
  let opened = false
  window.stage = async (name) => {
    restoreCamera()
    if (!opened) {
      await pack.ready
      light(0.778)
      drive(37)
      opened = true
    }
    const run = g.sprint.run
    if (name === 'grid') drive(3)
    if (name === 'front') pose(5.4, 2.1, 13.3, 1, -0.23, 2.3, 62)
    if (name === 'silver') pose(-7.92, 0.57, -2.89, -4.9, -0.17, 2.2, 53)
    if (name === 'bronze') pose(12.26, 1.2, -4.22, 8.8, -0.3, 1.46, 52)
    if (name === 'gold') pose(1.26, 0.32, 0.17, 4.4, -0.09, 4.43, 51)
    if (name === 'wide') pose(-1, 6.15, -12.4, 2, -0.16, 1.27, 59)
    if (name === 'launch') drive(48, 0.72)
    if (name === 'dust') drive(39, 0.83)
    if (name === 'catch') drive(49, 1)
    if (name === 'lead') drive(64, 1)
    if (name === 'race') {
      if (g.sprint.active && g.paused) g.menu.close()
      const c = document.querySelector('.pack-switch input')
      if (!c.checked) c.click()
      await pack.ready
      drive(3)
    }
    if (name === 'pause') {
      g.menu.toggle()
      drive(2)
      document
        .querySelector('.pack-switch')
        .scrollIntoView({ block: 'center', behavior: 'instant' })
    }
    if (name === 'solo') {
      const c = document.querySelector('.pack-switch input')
      c.click()
      if (g.menu.isOpen) g.menu.close()
      drive(4)
      if (pack.root.visible || pack.racing)
        throw Error('Opponents remained in solo')
      return 'Left race'
    }
    if (name === 'retry') {
      g.restartRun(true)
      await pack.ready
      drive(20)
    }
    if (!pack.racing) throw Error('Medal rivals did not load')
    const rank = pack.draw()
    if (rank < 1 || rank > 4 || !pack.root.visible) throw Error('Missing race')
    const cars = pack.root.children.filter((c) => c.isGroup && c.visible)
    const log = [name, rank, run.clock.toFixed(2), cars.length]
    if (name === 'grid' && cars.length !== 3) throw Error(JSON.stringify(log))
    if (
      pack.root.children.some(
        (o) => o.isMesh && o.geometry.drawRange.count > o.geometry.index.count,
      )
    )
      throw Error('Pool overflow')
    if (name === 'grid' || name === 'dust') {
      let tris = 0,
        calls = 0
      pack.root.traverseVisible((o) => {
        if (!o.isMesh) return
        tris +=
          (Math.min(o.geometry.drawRange.count, o.geometry.index.count) / 3) *
          (o.count || 1)
        calls++
      })
      log.push(tris, calls)
    }
    return log
  }
}
