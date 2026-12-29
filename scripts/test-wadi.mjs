import assert from 'node:assert/strict'
import { WadiProgress, wadi, gates, length } from '../src/wadi.js'
import { KarakRun } from '../src/karak-run.js'

const visit = (route, s, d = 0, v = 9, dt = 1 / 30) => {
  const p = wadi.point(s, d)
  return route.update(p.x, p.z, v, dt)
}
const circuit = new WadiProgress()
const features = new Set()
for (let s = 0; s <= length * 2; s++) {
  const p = wadi.point(s)
  assert.equal(visit(circuit, s), null)
  assert(Math.abs(wadi.side(p.x, p.z)) < 1e-8)
  assert(Number.isFinite(wadi.height(p.x, p.z, () => NaN)))
  assert(Math.abs(circuit.high - wadi.distance(s)) < 1e-7)
  features.add(circuit.hazard)
}
assert.equal(circuit.next, 2 * gates.length)
assert.equal(features.size, 6)
assert.equal(gates.length, 24)
assert(Math.abs(wadi.distance(length) - 1378.5) < 0.1)
const test = new WadiProgress()
for (let i = 0; i <= 37; i++) visit(test, i)
const high = test.high
assert.equal(visit(test, 39, 5.4, 25).reason, 'barrier')
const fast = visit(test, 44, 7, 25).loss,
  slow = visit(test, 39, 5.4, 5).loss
assert.equal(test.next, 0)
assert.equal(fast, 0.28)
assert.equal(slow, 0.12)
assert.equal(visit(test, 39, 5.4, 50).loss, 0.32)
assert.equal(visit(test, 39, 5.4, 0).loss, 0.1)
const reset = test.recovery()
assert.equal(visit(test, test.s), null)
assert(Math.abs(wadi.side(reset.x, reset.z)) < 0.001)
assert.equal(test.high, high)
for (let s = 25; s <= 43; s++) assert.equal(visit(test, s), null)
assert.equal(test.next, 1)
const scored = test.high
test.recovery()
visit(test, test.s)
assert.equal(test.high, scored)
for (let s = 43; s >= 40; s--) visit(test, s)
assert.equal(test.high, scored)
const edge = visit(test, 40, 13)
assert.equal(edge.reason, 'edge')
assert.equal(edge.loss, 0.1)
assert.equal(visit(test, 220, 0).reason, 'edge')
assert.equal(test.high, scored)
assert(!visit(test, 41, -10, 10, 0.17))
assert.equal(visit(test, 41, -10, 10, 0.17).reason, 'edge')
const rear = new WadiProgress()
for (let i = 0; i <= 40; i++) visit(rear, i)
assert.equal(visit(rear, 41, 4.7).reason, 'barrier')
const sample = {
  x: 0,
  z: 0,
  roll: 0,
  pitch: 0,
  heading: 0,
  speed: 10,
  impact: 0,
  airborne: false,
  slip: 0,
  progress: 0,
}
const run = new KarakRun(true)
run.start()
run.advance(0.1, { ...sample, penalty: slow, progress: 31 })
run.advance(0.1, { ...sample, progress: 20 })
assert.equal(run.metres, 31)
assert.equal(run.tea, 1 - slow)
run.advance(0.1, { ...sample, penalty: fast })
run.advance(0.1, { ...sample, penalty: fast })
assert.equal(run.status, 'running')
assert.equal(run.percent, 32)
run.advance(0.1, { ...sample, penalty: fast })
run.advance(0.1, { ...sample, penalty: fast })
assert.equal(run.status, 'empty')
function glassAfter(speed, hz, course) {
  const r = new KarakRun(course)
  r.start()
  for (let i = 0; i < 4 * hz; i++) {
    const x = (i * speed) / hz
    r.advance(1 / hz, {
      ...sample,
      x,
      speed,
      progress: x,
      pitch: 0.23 * Math.sin(x * 0.46),
    })
  }
  return r.tea
}
for (const hz of [20, 30, 60, 120]) {
  const careful = glassAfter(6, hz, true)
  const fast = glassAfter(14, hz, true)
  assert.equal(careful, 1)
  assert.equal(fast, 0.86) // One 14% spill before the recovery window.
  assert(fast < glassAfter(14, hz, false))
}
console.log(
  'Verified Wadi Sabr terrain, gates, recovery, scoring and speed-sensitive spills.',
)
