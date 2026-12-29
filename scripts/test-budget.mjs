import assert from 'node:assert/strict'
globalThis.window = { devicePixelRatio: 3 }
globalThis.matchMedia = () => ({ matches: true })
const { renderBudget, limited } = await import('../src/performance.js?mobile')
delete globalThis.matchMedia
const step = (g, b, seconds, hz) => {
  for (let i = 0; i < seconds * hz; i++) {
    const tier = b.sample(g, 1 / hz)
    if (tier) {
      g.tier = tier
      g.rig.maxPixelRatio = 1
      g.onResize()
    }
  }
}
for (const [w, h] of [
  [390, 844],
  [1280, 880],
  [360, 740],
  [700, 360],
]) {
  const b = renderBudget(true),
    sizes = []
  const g = {
    settings: { quality: 'auto' },
    tier: 'medium',
    photo: { active: false },
    rig: {
      maxPixelRatio: 1.32,
      renderer: { domElement: { clientWidth: w, clientHeight: h } },
    },
    onResize() {
      sizes.push(b.ratio(g, w, h, g.rig.maxPixelRatio))
    },
  }
  g.onResize()
  step(g, b, 60, 30)
  assert.equal(sizes.length, 1)
  assert.equal(g.tier, 'medium')
  b.sample(g, 0.24)
  step(g, b, 20, 30)
  assert.equal(sizes.length, 1)
  g.paused = true
  step(g, b, 50, 10)
  g.paused = false
  assert.equal(b.stats.changes, 0)
  step(g, b, 54, 22)
  assert.equal(g.tier, 'low')
  assert.equal(b.stats.level, 4)
  for (let i = 1; i < sizes.length; i++) {
    assert.ok(sizes[i] <= sizes[i - 1] + 0.00001)
    assert.ok(sizes[i] ** 2 * w * h >= 184999)
  }
  const size = sizes.at(-1)
  g.photo.active = true
  step(g, b, 4, 12)
  assert.ok(sizes.at(-1) > size)
  g.photo.active = false
  step(g, b, 3, 30)
  assert.equal(sizes.at(-1), size)
  step(g, b, 240, 30)
  assert.equal(b.stats.level, 0)
  assert.equal(
    sizes.at(-1),
    Math.min(1, Math.sqrt((limited ? 380000 : 620000) / (w * h))),
  )
  const before = b.stats.changes
  // Near misses either side of 30 Hz must not cause resize churn.
  for (let i = 0; i < 80; i++) step(g, b, 1, i % 2 ? 30 : 28)
  assert.equal(b.stats.changes, before)
  step(g, b, 12, 16)
  g.settings.quality = 'high'
  step(g, b, 30, 13)
  assert.equal(b.stats.level, 0)
  assert.equal(b.scale(g), 1)
}
const desktop = {
  settings: { quality: 'auto' },
  tier: 'high',
  watchdog: { sample: (dt, tier, on) => [dt, tier, on] },
}
assert.deepEqual(renderBudget(false).sample(desktop, 0.01), [
  0.01,
  'high',
  false,
])
delete globalThis.window
console.log(
  'Auto quality · stable 30 Hz, stalls, recovery, photo and manual overrides, tablet pixel bounds',
)
