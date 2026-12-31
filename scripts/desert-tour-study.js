// Use scripts/rally-study.py with the active mode, --mobile and --shots.
;() => {
  const g = game
  const assert = (ok, msg) => {
    if (!ok) throw Error(msg)
  }
  window.stage = async (name) => {
    if (name === 'wild') {
      const r = g.challenge.run,
        p = r.gold
      assert(p && r.spots.length === 6 && r.spots.variant, 'No wild trail')
      g.placeOnCourse(p.x, p.z, 0, 0)
      drive(30, 0.2)
      assert(
        r.gotGold && r.index === 0 && r.bonus === 5,
        'Incorrect optional gold',
      )
      g.restartRun()
      drive(12)
      assert(
        !g.challenge.run.gotGold && !g.challenge.run.bonus,
        'Gold was not reset',
      )
      return [r.region, r.gold, r.result]
    }
    if (name === 'today') {
      const run = g.karak.run
      assert(run.daily && run.fixed, 'Wrong shift')
      drive(70, 1)
      assert(run.status === 'running', 'Shift launch')
      g.restartRun()
      drive(12)
      assert(
        g.karak.run.path === run.path && g.karak.run.seed === run.seed,
        'Different daily',
      )
      return [run.seed, run.path, run.target.id]
    }
    if (name === 'relic') {
      const root = g.relic
      assert(
        root?.visible && !g.karak && !g.challenge,
        'No relic in free drive',
      )
      const { x, z } = root.position
      g.placeOnCourse(x - 6, z - 8, 0.64, 0)
      drive(34)
      const key = g.settings.region + 'relic'
      assert(
        JSON.parse(localStorage.getItem('shamal.passport.1')).won[key],
        'No trophy',
      )
      return [key, root.position, root.children.length]
    }
    if (name === 'trick') {
      drive(90, 1)
      const line = g.skillLine
      line.closeCall()
      drive(35, 1, -0.5, 0, 0.53)
      assert(line.points > 0, 'Lost link')
      const points = line.points
      line.bank()
      assert(g.bestTrail.path?.length >= 32, 'Missing PB ghost')
      return [points, g.bestTrail.path.length, g.wear.health]
    }
    if (name === 'slide') {
      drive(48, 0.75, 0.68, 0, 0.48)
      return [g.vehicle.telemetry.speedKph, g.wear.health, g.vehicle.soil.bank]
    }
    if (name === 'damage') {
      const system = g.extreme.enabled ? g.extreme : g.wear
      if (g.extreme.enabled) system.health = 30
      else system.hitPart('shell', Math.max(0, system.health - 30))
      drive(2)
      const state = () => [
        system.health,
        g.paintDamage.value,
        g.extreme.enabled,
        g.paused,
      ]
      assert(
        system.health === 30 && Math.abs(g.paintDamage.value - 0.7) < 0.001,
        'Damage paint did not update ' + state(),
      )
      if (g.extreme.enabled) system.health = 100
      else system.repair()
      drive(2)
      assert(
        g.paintDamage.value === 0,
        'Repair did not clean the paint ' + state(),
      )
      return state()
    }
    if (name === 'menu') {
      g.menu.toggle()
      drive(3)
      return document.querySelector('.line-panel')?.hidden
    }
  }
}
