// rally-study.py --mode 3 --region lahbab --mobile --car wagon
//   --script scripts/rock-recovery-study.js --shots impact,reset,away,last,closed
// Reproduce a stop in the Lahbab rock field observed during a long drive.
;() => {
  const g = game
  const hint = g.firstRun
  const button = g.input.touch.topLeft.querySelector(
    '.touch-chip:not(.touch-chip-icon)',
  )
  const armed = () => button.classList.contains('pull-free')
  const distance = () => Math.hypot(g.curPos.x + 277, g.curPos.z - 757)
  let retreat
  window.stage = (name) => {
    if (name === 'impact') {
      hint.seen = new Set(['compass', 'tyres'])
      g.placeOnCourse(-243, 760, -Math.PI / 2, -0.34)
      drive(240, 1)
      if (!armed() || distance() > 1 || g.vehicle.telemetry.speed > 1)
        throw Error('Missed the boulder or the recovery button')
      const label = document.documentElement.lang === 'ar' ? 'استعادة' : 'Reset'
      if (!hint.element.textContent.includes(label) || hint.dwell <= 0)
        throw Error('Stale first slide lesson at the boulder')
    } else if (name === 'reset') {
      button.click()
      drive(20)
      retreat = distance()
      if (armed() || retreat < 6 || hint.showing)
        throw Error('Failed to back clear or close the recovery hint')
    } else if (name === 'away') {
      drive(75, 1)
      if (distance() < retreat + 6 || g.vehicle.telemetry.forwardSpeed < 6)
        throw Error('Failed to drive away')
    } else if (name === 'last') {
      hint.cooldown = 0
      hint.driven = 46
      drive(2)
      if (!hint.done || hint.showing?.id !== 'menu')
        throw Error('Did not reach the final lesson')
    } else if (name === 'closed') {
      drive(210)
      if (
        !hint.done ||
        hint.showing ||
        hint.element.classList.contains('is-open')
      )
        throw Error('Final lesson stayed on screen after its timer ran out')
    } else throw Error(name)
    return {
      distance: distance(),
      speed: g.vehicle.telemetry.speedKph,
      hint: hint.showing && hint.element.textContent,
    }
  }
}
