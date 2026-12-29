import assert from 'node:assert/strict'
import { treadFill } from '../src/tread-fill.js'
import { roadWheel } from '../src/road-wheels.js'
import { rubberMask } from '../src/rubber-mask.js'

const loam = {
  press: 1,
  loose: 0.8,
  bank: 0.78,
  shed: 0.56,
  spinSlip: 0.1,
  treadSpeed: 14,
  forward: 14,
  side: 6,
  fill: 0,
}
function sample(config, hz = 60, contact = true) {
  const wheel = { ...loam, ...config }
  for (let n = 0; n < hz; n++) {
    wheel.fill = treadFill(wheel, 1 / hz, contact)
    assert.ok(wheel.fill >= 0 && wheel.fill <= 1)
  }
  return wheel.fill
}
const slide = sample({})
const coast = sample({ side: 0, spinSlip: 0, bank: 0, shed: 0 })
const dry = sample({ press: 1.2, fill: slide, loose: 0 })
const locked = sample({ treadSpeed: 0 })
const floating = sample({ fill: slide }, 60, false)
assert.ok(slide > coast * 2 && coast > locked && locked > dry)
assert.ok(floating < slide * 0.12 && floating > 0)
assert.equal(sample({ fill: slide, treadSpeed: 0, forward: 0, side: 0 }), slide)
assert.equal(sample({}, 60, false), 0)
assert.equal(sample({ press: 0 }), 0)
assert.equal(sample({ treadSpeed: -14, forward: -14, side: -6 }), slide)
for (const hz of [12, 20, 24, 30, 48, 60, 90, 120, 144, 240]) {
  assert.ok(Math.abs(sample({}, hz) - slide) < 1e-6)
}
for (const style of ['steel', 'alloy', 'beadlock']) {
  const { tyre, rim } = roadWheel(style)
  const { position: p, rubberMask: m } = tyre.attributes
  rubberMask(tyre)
  assert.equal(m, tyre.getAttribute('rubberMask'))
  assert.equal(m.count, p.count)
  assert.equal(m.itemSize * m.array.BYTES_PER_ELEMENT, 4)
  let clean = 0,
    hold = 0
  for (let i = 0; i < p.count; i++) {
    const r = Math.hypot(p.getY(i), p.getZ(i))
    const x = Math.abs(p.getX(i))
    if (r < 0.3) {
      assert.equal(m.getY(i), 0)
      continue
    }
    if (r > 0.422 && x < 0.036) {
      assert.ok(m.getY(i) < 0.2)
      clean++
    }
    if (Math.abs(r - 0.414) < 0.00001 && x < 0.0001) {
      assert.ok(m.getY(i) > 0.55)
      hold++
    }
  }
  assert.ok(hold >= 32 && clean > 10, JSON.stringify({ clean, hold }))
  tyre.dispose()
  rim.dispose()
}
console.log(
  'Tyres · moving tread storage, 12–240 Hz, airborne shedding, locked wheel, all three rubber meshes',
  { slide, coast, dry, locked, floating },
)
