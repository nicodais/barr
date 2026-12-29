import assert from 'node:assert/strict'
import { fallout } from '../src/fallout.js'
function pad(slope = 0) {
  const drops = []
  const bed = {
    cx: 0,
    cz: 0,
    uniforms: { uContactSize: { value: 193 } },
    patchY: Float32Array.from(
      { length: 625 },
      (_, i) => -((i % 25) - 12) * 2 * slope,
    ),
    deposit: (...x) => drops.push(x),
  }
  return { rain: fallout(bed), drops }
}
const base = {
  x: 0,
  z: 0,
  slide: 0.78,
  bank: 0.74,
  ux: 0,
  uz: 1,
  front: false,
  bike: false,
  half: 0.183,
  spin: 0,
  travel: 0.8,
  depth: 0.092,
  soft: 0.95,
}
const wheel = { contactY: 0, normalX: 0, normalZ: 0, normalY: 1 }
function distribute(slope, side = 1, flow = 0.93, changes = {}) {
  const { rain, drops } = pad(slope)
  rain.cast(
    { ...base, slide: base.slide * side, ...changes },
    wheel,
    { flow },
    side === 1 ? 3 : 2,
  )
  assert.equal(drops.length, 0)
  for (let i = 1; i <= 24; i++) {
    rain.advance()
    if (drops.length) {
      assert.equal(drops.length, 1)
      assert.equal(rain.size, 0)
      return [...drops[0], i]
    }
  }
  assert.equal(rain.size, 0)
  return null
}
const level = distribute(0),
  mirrored = distribute(0, -1)
const up = distribute(0.13),
  down = distribute(-0.13)
assert.deepEqual(
  mirrored,
  level.map((x, i) => (i === 0 || i === 2 ? -x : x)),
)
assert.ok(level[1] < -0.6 && level[0] > 0.5)
assert.ok(Math.abs(Math.hypot(level[2], level[3]) - 1) < 1e-6)
assert.ok(level[4] > 0.003 && level[4] <= 0.024)
assert.ok(up[5] < level[5] && level[5] < down[5])
assert.ok(up[1] > level[1] && level[1] > down[1])
assert.equal(distribute(0, 1, 0.99, { soft: 0.16 }), null)
assert.equal(distribute(0, 1, 0.99, { travel: 0 }), null)
assert.equal(distribute(0, 1, 0.01, { bank: 0 }), null)
const small = distribute(0, 1, 0.75, { travel: 0.3 })
assert.ok(small[4] < level[4])
const { rain, drops } = pad()
for (let j = 0; j < 1500; j++) {
  for (let i = 0; i < 4; i++)
    rain.cast({ ...base, x: i }, wheel, { flow: 0.88 }, i)
  assert.ok(rain.size <= 96)
  rain.advance()
}
for (let i = 0; i < 24; i++) rain.advance()
assert.equal(drops.length, 6000)
assert.ok(drops.every((d) => d.every(Number.isFinite)))
rain.cast(base, wheel, { flow: 1 }, 2)
rain.clear()
assert.equal(rain.size, 0)
console.log(
  'Heavy spray landed on both slopes. All 6,000 deposits accounted for, with no stationary or hard-ground discharge.',
)
