import assert from 'node:assert/strict'
import { build } from 'esbuild'
import {
  Wear,
  DriveScore,
  DigitalDrive,
  pedalGear,
  desertField,
  originalEdge,
  desertEdge,
  updateBoundary,
  returnPoint,
  heights,
  stride,
  tileSize,
  TrailHunt,
  survey,
  DeliveryRun,
  KarakRun,
} from '../src/gameplay/index.js'

// Refuse leaked platform dependencies even when an import is tree-shaken.
const core = await build({
  entryPoints: ['src/gameplay/index.js'],
  bundle: true,
  platform: 'neutral',
  write: false,
  metafile: true,
  format: 'esm',
})
for (const path of Object.keys(core.metafile.inputs))
  assert.ok(path.startsWith('src/'), path)
assert.doesNotMatch(
  core.outputFiles[0].text,
  /\b(window|document|localStorage|requestAnimationFrame|WebGLRenderer|performance|navigator)\b/,
)
assert.equal(typeof DeliveryRun, 'function')
assert.equal(typeof KarakRun, 'function')
assert.equal(
  new TrailHunt(
    'liwa',
    survey('liwa', () => 0),
  ).previous,
  null,
)

assert.equal(desertEdge, 2 * originalEdge)
assert.equal(tileSize, 128)
assert.equal(desertField('wadi'), null)
assert.equal(desertField('constructor'), null)
for (const region of ['liwa', 'badayer', 'lahbab', 'fossilrock']) {
  const field = desertField(region)
  assert.equal(field.peaks.length, 8)
  for (let i = -900; i <= 900; i += 10) {
    for (const edge of [-900, 900]) {
      assert.equal(field.height(i, edge, 3.25), 3.25)
      assert.equal(field.height(edge, i, -0.3), -0.3)
    }
  }
  const ground = (x, z) => field.height(x, z, 0)
  for (const { x, z } of field.peaks) {
    assert.ok(Math.max(Math.abs(x), Math.abs(z)) > originalEdge)
    assert.ok(ground(x, z) > 70)
    const cx = Math.floor(x / tileSize),
      cz = Math.floor(z / tileSize)
    const here = { cx, cz }
    const full = heights({ cx, cz }, ground)
    for (let i = 0; i < 8; i++)
      assert.equal(heights(here, ground, 8), undefined)
    assert.deepEqual(heights(here, ground, 1), full)
    const east = heights({ cx: cx + 1, cz }, ground)
    const north = heights({ cx, cz: cz + 1 }, ground)
    for (let i = 0; i < stride; i++) {
      assert.equal(full[(stride - 1) * stride + i], east[i])
      assert.equal(full[(i + 1) * stride - 1], north[i * stride])
    }
  }
  // Measure two-metre grades on a coarse sweep of the entire expansion.
  // This also detects cliffs at bucket edges and abrupt cut-offs at the apron.
  for (let x = -1800; x <= 1800; x += 12)
    for (let z = -1800; z <= 1800; z += 12) {
      if (Math.max(Math.abs(x), Math.abs(z)) < 880) continue
      const h = ground(x, z)
      const slope = Math.hypot(ground(x + 2, z) - h, ground(x, z + 2) - h) / 2
      assert.ok(h >= 0 && slope < 0.75)
    }
}

for (const field of [null, desertField('liwa')]) {
  const edge = field ? 1800 : 900
  const b = { fade: 0, returning: false }
  for (const sign of [-1, 1]) {
    assert.equal(updateBoundary(b, edge - 140, 0, 0.01, field), false)
    assert.equal(b.fade, 0)
    assert.equal(updateBoundary(b, 0, (edge - 70) * sign, 0.01, field), false)
    assert.equal(b.fade, 0.5)
    assert.equal(updateBoundary(b, edge + 3, sign * edge, 0.01, field), true)
    assert.equal(updateBoundary(b, edge + 4, sign * edge, 0.01, field), false)
    const { x, z, yaw } = returnPoint({ x: edge + 3, z: sign * edge }, field)
    assert.ok(x * Math.sin(yaw) + z * Math.cos(yaw) < 0)
    if (field) assert.deepEqual([x, z], [1580, 1580 * sign])
    else assert.ok(Math.abs(Math.hypot(x, z) - 680) < 1e-6)
    for (let i = 0; i < 60; i++) updateBoundary(b, x, z, 1 / 60, field)
    assert.equal(b.returning, false)
    assert.equal(b.fade, 0)
  }
}
const car = { stoppedTimer: 0, reverseRamp: 0 }
const held = { buttonBrake: true, brake: 1, throttle: 0, steer: 0 }
for (let i = 0; i < 12; i++) pedalGear(car, held, 1 / 60, 0, 4)
assert.ok(car.reverseRamp > 0)
pedalGear(car, held, 1 / 60, 4, 4)
assert.equal(car.reverseRamp, 0)
const input = { ...held, brake: 0, throttle: 1, steer: 1 }
new DigitalDrive().apply(input, 1 / 60, { forwardSpeed: 20 }, true, 0)
assert.ok(input.steer > 0 && input.steer < 0.2 && input.throttle > 0)
const damage = new Wear()
damage.hitPart('shocks', 55)
damage.hitPart('shell', 45)
assert.equal(damage.damping, 0.74)
assert.equal(damage.health, 0)
const end = damage.beginTow(100)
assert.equal(damage.towProgress, 0)
assert.equal(end, 5100)
assert.equal(damage.sampleTow(3600, end + 1000), 0.5)
assert.equal(damage.sampleTow(6200, end + 1000), 1)
damage.clearTow()
damage.repair()
assert.deepEqual(
  [damage.health, damage.damping, damage.towPending],
  [100, 1, false],
)

// A full jump, stop and bank without a scene, HUD or storage.
const events = []
const score = new DriveScore((event) => events.push(event))
score.select('lahbab')
let x = 0
function ticks(n, airborne = false, forwardSpeed = 25) {
  const t = {
    airborne,
    forwardSpeed,
    speedKph: forwardSpeed * 3.6,
    wheelsOnGround: airborne ? 0 : 4,
    slipAngle: 0,
    rollAngle: 0,
    pitchAngle: 0,
    verticalSpeed: airborne ? -4.5 : 0,
  }
  for (let i = 0; i < n; i++)
    score.step(t, (x += forwardSpeed / 60), 0, 1 / 60, {})
}
ticks(60)
ticks(48, true)
ticks(24)
ticks(42, false, 0)
const bank = events.at(-1)
assert.equal(bank.type, 'bank')
assert.ok(bank.best && bank.dirty && bank.medals === 1)
assert.ok(bank.points > 0 && score.book.air > 18)
score.reset(false)
assert.equal(score.book.points, bank.points)
score.select('liwa')
assert.equal(score.book.points, 0)
assert.equal(score.line.points, 0)
console.log(
  'Headless gameplay, four expanded regions, 32 ridge seams, reverse, repair and banking passed',
)
