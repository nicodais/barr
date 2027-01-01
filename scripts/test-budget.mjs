import assert from 'node:assert/strict'
globalThis.window = { devicePixelRatio: 3 }
globalThis.matchMedia = () => ({ matches: true })
const { renderBudget, renderSize, limited } = await import(
  '../src/performance.js?mobile'
)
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
// Early adaptation needs a sustained overload, not a cold shader compile.
for (const hz of [16, 22, 30, 60]) {
  const b = renderBudget(true)
  let changes = 0
  const g = {
    settings: { quality: 'auto' },
    tier: 'medium',
    onResize() {
      changes++
    },
  }
  for (let i = 0; i < 14; i++) b.sample(g, i === 9 ? 0.24 : 1 / hz)
  assert.equal(changes, 0)
  b.sample(g, 1 / hz)
  assert.equal(changes, hz < 24 ? 1 : 0)
  assert.equal(b.stats.level, changes)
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
    Math.min(1, Math.sqrt((limited ? 320000 : 520000) / (w * h))),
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
// Frame 15 can coincide with a tile crossing. Neither direction of the
// auto scaler should read layout, including after a real orientation change.
{
  const budget = renderBudget(true)
  let width = 390,
    height = 844
  const renderer = {
    get domElement() {
      throw Error('Unexpected layout read')
    },
    getSize: (target) => target.set(width, height),
  }
  const calls = []
  const g = {
    settings: { quality: 'auto' },
    tier: 'low',
    rig: { renderer },
    onResize(scaleOnly) {
      assert.equal(scaleOnly, true)
      const { clientWidth: w, clientHeight: h } = renderSize(renderer)
      calls.push([w, h, budget.stats.level])
    },
  }
  for (let n = 0; n < 15; n++) budget.sample(g, 1 / 12)
  width = 844
  height = 390
  step(g, budget, 24, 30)
  assert.deepEqual(calls, [
    [390, 844, 1],
    [844, 390, 0],
  ])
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

// Native high-DPI, window size, and saved Ultra must all obey the allocation
// limits. Repeat exactly the same resize to catch unnecessary canvas resets.
globalThis.window = { devicePixelRatio: 3, Desert: { ultra: false } }
const pc = await import('../src/performance.js?desktop')
assert.equal(pc.desktopTier(8), 'medium')
assert.equal(pc.desktopTier(4), 'low')
const area = (p, w, h, ratio) => {
  const q = p.drawingRatio(w, h, ratio)
  const dims = [Math.floor(w * q), Math.floor(h * q)]
  assert.ok(dims.every((n) => n <= 4096 && n > 0))
  return dims[0] * dims[1]
}
assert.ok(area(pc, 3840, 2160, 2) <= 2073600)
assert.ok(area(pc, 1440, 900, 1.5) <= 1650000)
assert.ok(area(pc, 8192, 720, 1) <= 1120000)
window.Desert.ultra = true
assert.equal(pc.desktopTier(12), 'high')
assert.ok(area(pc, 5120, 2880, 2) <= 3200000)
const rig = {
  domElement: {},
  resizes: 0,
  getPixelRatio() {
    return this.dpr
  },
  setDrawingBufferSize(w, h, q) {
    this.dpr = q
    this.domElement.width = Math.floor(w * q)
    this.domElement.height = Math.floor(h * q)
    this.resizes++
  },
}
for (let i = 0; i < 60; i++) pc.resizeRenderer(rig, 1920, 1080, 0.8)
pc.resizeRenderer(rig, 0, 0, 1)
pc.resizeRenderer(rig, 1080, 1920, 0.8)
assert.equal(rig.resizes, 2)
const scan = { shamalReady: Promise.resolve() }
window.Desert.map = () => scan
assert.equal(
  await pc.wallMap(
    { loadAsync: () => assert.fail('duplicate texture') },
    'color',
  ),
  scan,
)
globalThis.document = { wasDiscarded: true }
const discarded = await import('../src/performance.js?discard')
assert.ok(discarded.safeGraphics)
assert.equal(discarded.desktopTier(12), 'low')
assert.equal(
  discarded.profile('high', {}, { shadows: true, scatterDensity: 1 }).shadows,
  false,
)
assert.ok(area(discarded, 3840, 2160, 2) <= 921600)
delete globalThis.document
globalThis.location = { search: '?graphics=safe' }
globalThis.matchMedia = () => ({ matches: true })
const safe = await import('../src/performance.js?safe')
assert.ok(safe.safeGraphics && safe.limited)
assert.equal(discarded.grainCapacity, 9600)
assert.equal(safe.grainCapacity, 3900)
const auto = await import('../src/performance.js?mobile')
for (const platform of [safe, auto]) {
  assert.equal(platform.grainCapacity, platform.limited ? 3900 : 6000)
  for (const [tier, maxDust] of [
    ['low', 90],
    ['medium', 180],
    ['high', 320],
  ]) {
    const slots = platform.profile(tier, {}, { maxDust }).maxDust * 30
    assert.ok(slots <= platform.grainCapacity)
  }
}
assert.ok(area(safe, 844, 390, 2) <= 320000)
assert.equal(
  safe.profile('high', {}, { shadows: true, maxDust: 300 }).shadows,
  false,
)
delete globalThis.location
delete globalThis.matchMedia
delete globalThis.window
console.log(
  'Verified desktop and mobile memory limits, duplicate resizes, shared scans and recovery profiles',
)
