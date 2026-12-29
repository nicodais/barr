import assert from 'node:assert/strict'
import { Line, bankRecord, lineBook, earned, targets } from '../src/lines.js'

function simulate(hz) {
  const events = []
  const q = new Line((e) => events.push(e))
  const dt = 1 / hz
  let x = 0
  function drive(seconds, extra = {}, input = {}) {
    const t = {
      airborne: false,
      rolledOver: false,
      wheelsOnGround: 4,
      slipAngle: 0,
      pitchAngle: 0,
      rollAngle: 0,
      verticalSpeed: 0,
      speedKph: 90,
      forwardSpeed: 25,
      ...extra,
    }
    for (let i = 0; i < Math.round(seconds * hz); i++) {
      x += t.forwardSpeed * dt
      q.tick(t, x, 7.31, dt, input)
    }
  }
  const jump = (s) =>
    drive(s, { airborne: true, wheelsOnGround: 0, verticalSpeed: -4.5 })
  const drift = (d, a) =>
    drive(d, { slipAngle: a }, { steer: -a, handbrake: 0.3 })
  const park = () => drive(0.61, { forwardSpeed: 0, speedKph: 0 })
  drive(1, { rollAngle: 0.62, slipAngle: 0.3 })
  assert.equal(q.points, 0, 'no points for involuntary side slip')
  jump(0.14)
  drive(0.35)
  assert.equal(q.points, 0, 'ignore suspension chatter')
  jump(0.8)
  drive(0.4)
  assert.equal(q.label, 'landings')
  assert(q.record.air > 18 && q.record.air < 21)
  assert.equal(q.record.landings, 1)
  drive(1.2, { speedKph: 139, forwardSpeed: 38.62 })
  jump(0.8)
  drive(0.4)
  assert.equal(
    q.multiplier,
    1,
    'straight run through crests cannot earn multipliers',
  )
  park()
  const flat = events.at(-1)
  assert.equal(flat.type, 'bank')
  assert.equal(flat.result.landings, 2)
  assert(flat.points > 390 && flat.points < 900)
  drift(1, 0.42)
  assert.equal(q.label, 'drift')
  drift(0.8, -0.41)
  assert.equal(q.label, 'switches')
  assert.equal(q.multiplier, 2)
  assert.equal(q.record.switches, 1)
  jump(1.4)
  drive(0.62)
  assert.equal(q.multiplier, 2.5)
  const score = q.points
  drive(2)
  assert(q.progress > 0 && q.progress < 0.7)
  assert.equal(q.points, score)
  drive(2.1)
  const combo = events.at(-1)
  assert.equal(combo.type, 'bank')
  assert.equal(combo.links, 3)
  assert(combo.points > flat.points * 2)
  assert.equal(q.points, 0)
  drift(0.52, 0.36)
  assert(q.points > 0)
  drive(0.15, { rolledOver: true })
  assert.equal(events.at(-1).reason, 'roll')
  assert.equal(q.points, 0)
  jump(0.9)
  x += 116
  drive(0.31)
  assert.equal(events.at(-1).reason, 'reset')
  assert.equal(q.points, 0)
  drive(1, { pitchAngle: -0.45, verticalSpeed: -9 }, { steer: 0.24 })
  assert.equal(q.label, 'dive')
  drive(0.7, { rollAngle: -0.46 }, { steer: 0.49 })
  assert.equal(q.label, 'carve')
  for (let i = 0; i < 8; i++) drift(0.33, i % 2 ? 0.35 : -0.35)
  assert.equal(q.multiplier, 4)
  q.reset()
  drive(7, { slipAngle: 0.6, forwardSpeed: -12 }, { steer: 0.65 })
  assert.equal(q.points, 0, 'no reverse exploit')
  return combo
}
const scores = [30, 60, 90, 120].map(simulate)
assert.ok(
  Math.max(...scores.map((e) => e.points)) -
    Math.min(...scores.map((e) => e.points)) <
    70,
)
const map = new Map()
const storage = { setItem: (k, v) => map.set(k, v), getItem: (k) => map.get(k) }
const book = lineBook('liwa', storage)
const points = { points: 6500, drift: 42, links: 4, air: 51 }
assert.equal(earned('liwa', book), 0)
assert.equal(bankRecord('liwa', book, points, storage).won.length, 4)
assert.equal(earned('liwa', lineBook('liwa', storage)), 4)
assert.equal(bankRecord('liwa', book, points, storage).won.length, 0)
assert.equal(lineBook('badayer', storage).points, 0)
assert.equal(lineBook('liwa', { getItem: () => '{bad json' }).points, 0)
assert.equal(
  lineBook('liwa', { getItem: () => '{"points":"8000","drift":-1}' }).points,
  0,
)
assert.equal(Object.keys(targets).length, 4)
console.log(
  'Skill chain · 30–120 Hz, banking, roll loss, reset, involuntary slip, multiplier cap, storage',
  scores.map((e) => e.points),
)
