import assert from 'node:assert/strict'
import { lab } from './vehicle-lab.mjs'
import { instrument } from './lab-bed.mjs'
const spawn = await lab()
function drift({ soft = 0.9, pressure = 0.5, sign = 1, type = 'wagon' } = {}) {
  const { car, step, advance, destroy, bed } = spawn({
    type,
    soft,
    pressure,
    attach: instrument,
  })
  const s = car.soil,
    t = car.telemetry
  advance(120)
  car.body.setLinvel({ x: 0, y: 0, z: 22 }, true)
  advance(12, 0.85)
  assert.ok(Math.abs(t.slipAngle) < 0.001 && Math.abs(car.position.x) < 0.001)
  const straight = s.drag
  let drag = 0,
    bank = 0,
    depth = 0,
    lean = 0,
    spread = 0,
    slip = 0,
    speed = 0,
    into
  for (let i = 0; i < 190; i++) {
    if (i < 36) step(0.96, 0.51 * sign, 0.32)
    else if (i < 57) step(0.84, 0.16 * sign)
    else if (i < 71) step(0.58, -0.3 * sign)
    else step(0.85)
    const [a, b] = car.sandSink
    drag = Math.max(drag, s.drag)
    bank = Math.max(bank, s.bank)
    depth = Math.max(depth, ...car.sandSink)
    lean = Math.max(lean, t.rollAngle * sign)
    spread = Math.max(spread, sign * (a - b))
    slip = Math.max(slip, t.slipAngle * sign)
    if (i === 70) speed = t.speedKph
    if (i === 35) into = s.bank
    assert.ok(t.wheelsOnGround === 4 && !t.rolledOver)
    assert.ok(s.work >= 0 && s.drag >= 0)
    for (const w of s.wheels) {
      assert.ok(w.work >= 0 && w.cut >= 0 && w.cut <= 0.114)
      assert.ok(w.load >= 0 && w.load <= 3.2)
      assert.ok(Math.abs(w.shear) <= 1 && w.bank >= 0)
    }
  }
  assert.ok(
    Math.abs(t.slipAngle) < 0.025 && s.bank < 0.14,
    'Must be able to regain grip',
  )
  const marks = bed.marks.size
  car.warpTo(12, 15, 0)
  assert.equal(s.bank + s.work + s.heave + s.drag, 0)
  assert.ok(
    car.sandSink.every((d) => !d) &&
      s.wheels.every((w) => w.cut === 0 && w.load === 0),
  )
  // The first new contact cannot transfer a rut across the map.
  advance(8)
  assert.ok(t.airborne && s.work === 0 && s.lateral === 0)
  destroy()
  return { straight, drag, bank, depth, lean, spread, slip, speed, into, marks }
}
const soft = drift(),
  mirror = drift({ sign: -1 }),
  hard = drift({ soft: 0 }),
  middle = drift({ soft: 0.48 })
assert.equal(hard.drag + hard.depth + hard.straight + hard.bank, 0)
assert.ok(soft.depth > 0.092 && soft.depth <= 0.114 && soft.spread > 0.018)
assert.ok(
  soft.drag > middle.drag &&
    middle.drag > middle.straight &&
    middle.drag > 0.45,
)
assert.ok(soft.into > 0.32 && soft.lean > hard.lean * 2)
assert.ok(
  soft.slip > 0.35 &&
    soft.slip < 0.79 &&
    soft.speed > 60 &&
    soft.speed < hard.speed,
)
assert.ok(soft.marks > 600)
for (const k of ['speed', 'drag', 'lean', 'spread', 'slip'])
  assert.ok(Math.abs(soft[k] - mirror[k]) < 0.001, 'Left/right bias in ' + k)
const aired = drift({ pressure: 0 }),
  road = drift({ pressure: 1 })
assert.ok(aired.depth < road.depth && aired.drag < road.drag)
for (const type of ['pickup', 'buggy', 'moto']) {
  const r = drift({ type })
  assert.ok(
    r.slip > 0.18 && r.depth > 0.05 && r.lean < 0.14 && r.speed > 58,
    type + ' stability',
  )
}
// Traverse a compacted base without stamping a new pass. The floor must
// carry the tyre and rolling resistance must fall on the packed strip.
function traverse(packed) {
  const { car, bed, advance, destroy } = spawn({
    soft: 0.83,
    attach: instrument,
  })
  advance(100)
  for (let j = -18; j < 128; j++)
    for (let i = -6; i < 7; i++)
      bed.marks.set((32768 + i) * 65536 + 32768 + j, {
        time: bed.time,
        depth: -0.052,
        packed,
      })
  bed.advance = null
  car.body.setLinvel({ x: 0, y: 0, z: 19 }, true)
  advance(23, 0.16)
  const drag = car.soil.drag
  assert.ok(car.sandSink[0] > 0.049)
  destroy()
  return drag
}
assert.ok(traverse(0.92) < traverse(0) * 0.73)
console.log(
  'Sand contact: axle loading, pressure, compaction, energy, recovery and symmetry passed',
)
