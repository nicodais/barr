// Run through start-drive.py --tow. Keep the real simulation, timer, UI,
// saved progress and restart hooks. Inject only damage and test scores.
() => {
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
  w.hitPart('shell', 25)
  advance(1)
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
  const at = [g.curPos.x, g.curPos.z]
  advance(148, 1)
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
      hud.respawn.hidden,
    'Tow failed to repair',
  )
  assert(
    icon.style.color === 'rgb(67, 234, 157)',
    'Car did not turn green after repair',
  )
  if (hunt) assert(hunt.found === 1 && !hunt.resets, 'Flag or reset penalty')
  if (run?.delivery)
    assert(
      run.target.cafe && run.score === 370 && !run.towing,
      'Incorrect cafe or score',
    )
  else if (run) assert(run.bank === 85, 'Bank changed after tow')
  if (run) {
    if (run.delivery) run.left = 0.4
    else run.time = 59.6
    w.hitPart('motor', 100)
    advance(15)
    assert(
      run.status === 'timeout' && !g.finish.element.hidden && !e.destroyed,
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
