// rally-study.py --mode 3 --region lahbab --mobile --car wagon
//   --script scripts/rock-recovery-study.js --shots impact,reset,away,turn,last,closed
// Reproduce a stop in the Lahbab rock field observed during a long drive.
;() => {
  const g = game
  const hint = g.firstRun
  const button = g.input.touch.topLeft.querySelector(
    '.touch-chip:not(.touch-chip-icon)',
  )
  const armed = () => button.classList.contains('pull-free')
  // Aim at the centre of the rock. The old grazing approach rolled the
  // wagon, which clears the safe approach history on automatic recovery.
  const distance = () => Math.hypot(g.curPos.x + 276.48, g.curPos.z - 759)
  let retreat
  window.stage = (name) => {
    if (name === 'impact') {
      hint.seen = new Set(['compass', 'tyres'])
      g.placeOnCourse(-243, 761.5, -Math.PI / 2, -0.34)
      drive(240, 1)
      if (!armed() || distance() > 1 || g.vehicle.telemetry.speed > 1)
        throw Error(
          'Missed the boulder or the recovery button ' +
            JSON.stringify([armed(), distance(), g.vehicle.telemetry.speed]),
        )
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
    } else if (name === 'turn') {
      // Steering can fail independently from throttle after a recovery.
      // Compare the body heading on the ground, excluding nose pitch.
      const heading = () => {
        const { x, y, z, w } = g.vehicle.body.rotation()
        return Math.atan2(2 * (w * y + x * z), 1 - 2 * (x * x + y * y))
      }
      const entry = heading()
      drive(24, 0.7, 0.65)
      const delta = heading() - entry
      const radians = Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta)))
      const steering = Math.abs(g.vehicle.steerAngle)
      if (!(radians > 0.05 && steering > 0.02 && !armed()))
        throw Error(
          'Steering after reset ' + JSON.stringify({ radians, steering }),
        )
      return { radians, steering, distance: distance() }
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
