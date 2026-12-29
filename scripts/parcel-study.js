// Freeze the same contact during a drift. Compare the contribution of
// each effect from a point just above the surface, with real tyre geometry.
;() => {
  const scene = game.rig.scene
  light(0.71)
  drive(14)
  drive(59, 1)
  drive(9, 1, 0.49, 0, 0.51)
  drive(10, 0.95, 0.68, 0, 0.46)
  drive(12, 0.93, 0.39)
  pose(-3.01, -0.21, -0.56, -0.89, -0.59, -0.98, 41)
  const named = (s) => scene.getObjectByName(s)
  const sources = [
    [game.sandSpray.mesh, 'fan'],
    [named('Wind and tyre transport'), 'plume'],
    [game.grains.mesh, 'grain'],
    [named('Skipping sand'), 'pebbles'],
  ].map(([o, k]) => [o, k, o.visible])
  window.stage = (name) => {
    for (const [o, k, v] of sources)
      o.visible = v && (name === 'all' || name === k)
    return sources.filter(([o]) => o.visible).map(([, k]) => k)
  }
}
