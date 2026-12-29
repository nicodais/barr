// rally-study.py --mobile --region badayer --mode 3 --car wagon
//   --script scripts/pylon-recovery-study.js --shots impact,reverse,reset,away
// A real steep approach to the first transmission tower. Leave the player
// stalled in reverse, then use the actual touch button to request recovery.
;() => {
  const g = game,
    vehicle = g.vehicle,
    button = g.input.touch.topLeft.querySelector(
      '.touch-chip:not(.touch-chip-icon)',
    )
  const distance = () => Math.hypot(g.curPos.x + 80, g.curPos.z + 540)
  const card = g.poiCard,
    map = document.querySelector('#ui .mini-map')
  function checkCard(open) {
    const arabic = document.documentElement.lang === 'ar'
    const title = arabic ? 'خط نقل الكهرباء' : 'The Transmission Line'
    if (
      g.activePoi !== 'pylons' ||
      card.title.textContent !== title ||
      card.header.getAttribute('aria-expanded') !== String(open) ||
      card.timer !== null ||
      !!map.offsetWidth === open
    )
      throw Error('Discovery or map visibility changed')
    if (
      !open &&
      map.getBoundingClientRect().top <
        card.element.getBoundingClientRect().bottom
    )
      throw Error('Place label covers the map')
  }
  let stopped, retreat
  window.stage = (name) => {
    if (name === 'impact') {
      light(0.773)
      g.placeOnCourse(-80, -557, 0, 0)
      drive(52)
      drive(100, 0.7)
      if (distance() > 5 || vehicle.telemetry.speed > 1)
        throw Error('Wagon missed the support')
      checkCard(false)
      card.header.click()
      checkCard(true)
      card.header.click()
      checkCard(false)
    } else if (name === 'reverse') {
      drive(96, 0, -0.32, 1)
      stopped = distance()
      if (stopped > 5 || vehicle.reverseRamp < 0.9)
        throw Error('Missed the stalled reverse')
      if (!button.classList.contains('pull-free'))
        throw Error('Missing recovery prompt')
    } else if (name === 'reset') {
      button.click()
      drive(20)
      retreat = distance()
      if (retreat < stopped + 4 || button.classList.contains('pull-free'))
        throw Error('Reset beside the same obstacle')
    } else if (name === 'away') {
      drive(60, 0.96)
      if (distance() < retreat + 4 || vehicle.telemetry.forwardSpeed < 5)
        throw Error('Rolled back into the support')
    } else throw Error(name)
    return [distance(), vehicle.telemetry.forwardSpeed]
  }
}
