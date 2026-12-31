// Run through start-drive.py --tow. Keep the real simulation, timer, UI,
// saved progress and restart hooks. Inject only damage and test scores.
;() => {
  const g = game,
    e = g.extreme,
    w = g.wear
  const run = g.karak?.run,
    hunt = g.challenge?.run
  const assert = (ok, message) => {
    if (!ok) throw Error(message)
  }
  g.input.update = () => {}
  const advance = (frames, throttle = 0) => {
    for (let i = 0; i < frames; i++) {
      g.input.vehicle = { ...g.input.vehicle, throttle, brake: 0, steer: 0 }
      g.frame(g.lastTime + 1000 / 30 + 0.0001)
    }
  }
  const damage = document.querySelector(
    run ? (run.delivery ? '.car-state' : '.k-condition') : '.damage-hud',
  )
  const icon = damage.querySelector('.damage-icon')
  assert(
    icon &&
      !damage.querySelector('meter') &&
      icon.style.color === 'rgb(67, 234, 157)',
    'Missing green car',
  )
  advance(32, 0.4)
  const sport = g.settings.duneBash && !run && !hunt
  let banked
  if (sport) {
    // The later 720-point combo must be lost without replacing this record.
    g.skillLine.base = 480
    g.skillLine.bank()
    banked = g.lines.book().points
    assert(banked === 480, 'Missing banked Dune Bash score')
  }
  if (run) {
    assert(run.status === 'running', 'Did not start')
    if (run.delivery) {
      const arrow = document.querySelector('.shift-nav svg')
      assert(
        arrow.style.transform.startsWith('rotate(') && !icon.style.transform,
        'Only the navigation arrow should turn toward the delivery',
      )
      run.score = 370
    }
  }
  if (hunt) {
    hunt.found = 1
    hunt.checkpoint = 0
  }
  w.hitPart('shocks', 20)
  w.hitPart('motor', 25)
  advance(2)
  const hud = g.damageHud
  if (!run)
    assert(
      hud.value.textContent === '45%' &&
        hud.element.getAttribute('aria-valuenow') === '45',
      'Wrong combined damage',
    )
  if (g.settings.duneBash && !run) {
    g.skillLine.base = 720
    g.skillLine.left = 3
    g.skillLine.label = 'drift'
    advance(1)
    const a = hud.element.getBoundingClientRect()
    const b = g.lines.hud.getBoundingClientRect()
    assert(
      a.width && b.width && Math.max(b.top - a.bottom, a.top - b.bottom) >= 2,
      'Score overlaps damage ' + JSON.stringify([a, b]),
    )
  }
  w.hitPart('shell', 30)
  advance(2)
  if (!run)
    assert(
      hud.element.getAttribute('aria-valuenow') === '75' &&
        hud.element.classList.contains('damage-critical'),
      'No warning',
    )
  if (run && !run.delivery) {
    // Inject at impact. Coasting before the hit normally banks a streak.
    run.bank = 85
    run.streak = 60
    run.cool = 0
  }
  // Let the wear detector see a real upside-down pose on the final hit.
  // Wadi and delivery also exercise the normal non-rollover damage path.
  if (!run) {
    // Crossing the warning threshold and rolling straight away now
    // counts as one accident. Stage a separate roll at 85% damage.
    w.hitPart('shocks', 10)
    advance(18)
    assert(w.health === 15 && !w.cool, 'Expected a fresh rollover')
    g.vehicle.body.setRotation({ x: 0, y: 0, z: 1, w: 0 }, true)
  } else w.hitPart('shell', 25)
  const update = g.terrain.update
  const draw = Desert.draw
  let terrainCalls = 0,
    draws = 0
  g.terrain.update = function (...args) {
    terrainCalls++
    return update.apply(this, args)
  }
  Desert.draw = function (...args) {
    draws++
    return draw.apply(this, args)
  }
  advance(1)
  assert(!terrainCalls && !draws, 'Scene blocked the first timer frame')
  assert(
    e.destroyed && hud.respawn.textContent.includes('5') && !hud.respawn.hidden,
    'No 5 s countdown',
  )
  assert(icon.style.color === 'rgb(255, 60, 58)', 'Missing red car')
  if (run?.delivery)
    assert(
      run.towing && !run.order && !run.tea && run.lost === 1,
      'Active order survived',
    )
  else if (run)
    assert(run.pending === 0 && run.bank === 85, 'Lost bank or kept bonus')
  if (g.skillLine) assert(g.skillLine.points === 0, 'Combo survived')
  g.restartRun(true)
  assert(e.destroyed && run === g.karak?.run, 'Restart bypassed tow')
  const before = run?.time ?? hunt?.elapsed
  const clock = document.querySelector('.challenge-time')
  const atImpact = clock?.textContent
  const at = [g.curPos.x, g.curPos.z]
  const rig = hud.respawn.querySelector('.tow-rig')
  const progress = hud.respawn.querySelector('.tow-track i')
  const visible = (node) => getComputedStyle(node).display !== 'none'
  assert(
    g.view.root.visible && visible(rig) && visible(hud.respawn),
    'Missing recovery',
  )
  const camera = g.chase.camera.position.clone()
  const deadline = e.respawnAt
  advance(1, 1)
  assert(terrainCalls && draws === 1, 'Scene did not resume on the next frame')
  g.terrain.update = update
  Desert.draw = draw
  advance(23, 1)
  g.menu.toggle()
  advance(60, 1)
  assert(g.paused && !visible(hud.respawn), 'Tow covered menu')
  g.menu.toggle()
  advance(1, 1)
  assert(
    !g.paused &&
      visible(hud.respawn) &&
      Math.abs(e.respawnAt - deadline - 2000) < 0.2,
    'Pause advanced tow',
  )
  advance(50, 1)
  if (hunt) {
    assert(
      clock?.textContent !== atImpact &&
        hunt.result ===
          Math.max(0, hunt.elapsed + 2 * hunt.resets - hunt.bonus),
      'Trail Hunt clock stopped during recovery',
    )
  }
  assert(
    !visible(rig) &&
      visible(hud.respawn.querySelector('.tow-tool')) &&
      Math.abs(parseFloat(progress.style.transform.split('(')[1]) - 0.5) <
        0.005,
    'Repair transition or progress missing',
  )
  assert(
    g.view.root.visible &&
      (g.chase.reducedMotion || camera.distanceTo(g.chase.camera.position) > 1),
    'Stalled tow camera',
  )
  advance(73, 1)
  assert(
    e.destroyed && !hud.respawn.hidden && hud.respawn.textContent.includes('1'),
    'Short tow',
  )
  assert(g.curPos.x === at[0] && g.curPos.z === at[1], 'Car moved during tow')
  const elapsed = (run?.time ?? hunt?.elapsed) - before
  if (run || hunt)
    assert(Math.abs(elapsed - 148 / 30) < 0.08, 'Clock drift ' + elapsed)
  advance(3)
  assert(
    !e.destroyed &&
      w.health === 100 &&
      g.vehicle.driveHealth === 1 &&
      g.view.root.visible &&
      g.vehicle.body.isEnabled() &&
      !g.audio.wrecked &&
      !document.body.classList.contains('towing') &&
      hud.respawn.hidden,
    'Tow failed to repair',
  )
  assert(
    icon.style.color === 'rgb(67, 234, 157)',
    'Car did not turn green after repair',
  )
  if (sport) {
    const stored = JSON.parse(
      localStorage.getItem('shamal.lines.1.' + g.lines.area()),
    )
    assert(
      g.lines.book().points === banked && stored?.points === banked,
      'Tow changed the banked Dune Bash score',
    )
  }
  if (hunt) assert(hunt.found === 1 && !hunt.resets, 'Flag or reset penalty')
  if (run?.delivery)
    assert(
      run.target.cafe && run.score === 370 && !run.towing,
      'Incorrect cafe or score',
    )
  else if (run) assert(run.bank === 85, 'Bank changed after tow')
  advance(45, 1)
  assert(g.vehicle.telemetry.speedKph > 2, 'Car still immobilized after tow')
  if (!run && !hunt) {
    // The optional Extreme switch has its own impact detector and blast.
    // Simulate a second wreck without replacing the game or the HUD.
    g.setExtremeMode(true)
    e.protectedUntil = g.lastTime
    e.impact(4, g.lastTime)
    assert(e.health === 100, 'Extreme scrape caused damage')
    e.impact(30, g.lastTime)
    assert(e.health === 35 && !e.destroyed, 'Extreme impact cap')
    advance(12)
    assert(e.damage(35, g.lastTime), 'Extreme damage ignored')
    g.explodeVehicle()
    assert(!hud.respawn.hidden && visible(rig), 'Missing first blast frame')
    advance(75, 1)
    assert(
      g.view.root.visible && hud.respawn.classList.contains('repair'),
      'Missing Extreme repair',
    )
    advance(76, 1)
    assert(
      !e.destroyed &&
        e.health === 100 &&
        hud.respawn.hidden &&
        g.vehicle.body.isEnabled() &&
        g.view.root.visible,
      'Extreme tow did not finish',
    )
    g.setExtremeMode(false)
  }
  if (run) {
    if (run.delivery) run.left = 0.4
    else run.time = 59.6
    w.hitPart('motor', 100)
    advance(15)
    assert(
      run.status === 'timeout' &&
        !g.finish.element.hidden &&
        !e.destroyed &&
        hud.respawn.hidden &&
        !document.body.classList.contains('towing'),
      'Buzzer did not beat the tow',
    )
    document.querySelector('.k-retry').click()
    advance(4)
    assert(
      g.karak.run.status === 'ready' && w.health === 100 && !e.destroyed,
      'Retry remained locked',
    )
  }
  return ['5s tow passed', elapsed || 0]
}
