// rally-study.py --mode 3 --region fossilrock --script scripts/wear-study.js
// --shots wall,reset,fall,recover,extreme
;() => {
  const g = game
  const car = g.vehicle
  const w = g.wear
  const assert = (ok, msg) => {
    if (!ok) throw Error(msg + ' ' + JSON.stringify([g.curPos,w]))
  }
  let bent
  window.stage = (name) => {
    if (name === 'wall') {
      const fort = g.regionPois().find((p) => p.model === 'mleiha')
      assert(
        !g.karak && !g.extreme.enabled && fort,
        'Expected Fossil Rock free drive',
      )
      // Drive through the near gate and into the opposite gatepost.
      g.placeOnCourse(fort.x - 0.95, fort.z - 16, 0.205, 0)
      drive(34)
      assert(w.health === 100, 'Impact on spawn')
      for (let i = 0; i < 140 && w.health === 100; i++) drive(1, 1)
      // The instruments sample the previous completed physics state.
      drive(4)
      assert(
        w.motor > 0 && car.driveHealth < 1 && !g.damageHud.element.hidden,
        'Missing frontal hit',
      )
    } else if (name === 'reset') {
      g.restartRun(true)
      drive(35)
      assert(w.health === 100 && car.driveHealth === 1, 'Restart failed')
    } else if (name === 'fall') {
      g.placeOnCourse(0, 0, 0, 0)
      drive(35)
      const p = car.body.translation()
      p.y += 9
      car.body.setTranslation(p, true)
      drive(50)
      assert(w.shocks > 0 && w.health < 100, 'Suspension not damaged')
      bent = w.health
    } else if (name === 'recover') {
      g.recoverVehicle()
      drive(25)
      assert(w.health === bent, 'Recovery changed health')
    } else if (name === 'extreme') {
      g.setExtremeMode(true)
      drive(10)
      assert(
        g.extreme.enabled && w.health === 100 && car.driveHealth === 1,
        'Extreme override failed',
      )
      g.setExtremeMode(false)
      drive(10)
      assert(!g.extreme.enabled && w.health === 100, 'Extreme did not clear')
    }
    return [
      w.health,
      w.part,
      car.driveHealth,
      Math.round(g.curPos.x),
      Math.round(g.curPos.z),
    ]
  }
}
