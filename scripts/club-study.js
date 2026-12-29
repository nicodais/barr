;() => {
  const g = game
  window.stage = (name) => {
    if (name === 'start') {
      if (g.vehicle.boostLevel !== 1 || g.vehicle.treadLevel !== 1)
        throw Error('Upgrades missing')
      return [
        g.vehicle.tuning.engineForce,
        g.vehicle.boostLevel,
        g.vehicle.treadLevel,
      ]
    }
    if (name === 'cab') {
      document
        .querySelector('.view-select:not(.layout-choice) .menu-chips')
        .children[4].click()
      drive(67, 0.86)
      if (!g.onboard) throw Error('Cockpit not selected')
      return [g.onboard, g.vehicle.telemetry.speedKph]
    }
    if (name === 'drag') {
      document
        .querySelector('.view-select:not(.layout-choice) .menu-chips')
        .children[0].click()
      drive(16, 1, 0.68, 0, 0.7)
      return [
        g.vehicle.soil.heave,
        g.vehicle.soil.transfer,
        g.vehicle.soil.churn,
      ]
    }
    if (name === 'side') {
      orbit(5, 0.17, -3.6, 0, 0.04, 0.12, 52)
      return g.settings.vehicle.body
    }
    if (name === 'menu') {
      g.menu.toggle()
      drive(3)
      return g.menu.isOpen
    }
  }
}
