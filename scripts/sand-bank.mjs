// Exercise the tyre forces against sloping support normals. The game
// controller, WASM, chassis mass, suspension and timing are unchanged.
import { lab } from './vehicle-lab.mjs'
import { instrument } from './lab-bed.mjs'
import assert from 'node:assert/strict'
const make = await lab(process.argv.includes('--stock'))
const stock = process.argv.includes('--stock')
let runs = 0,
  slumps = 0
function bank(type, soft, angle, axis, sign, steer) {
  const { car, world, floor, bed, step, destroy } = make({
    type,
    soft,
    attach: stock ? null : instrument,
  })
  // Keep the terrain plane through the origin and align the vehicle
  // with it before dropping it onto the slope.
  const a = (sign * angle * Math.PI) / 180
  const R = { x: 0, y: 0, z: 0, w: Math.cos(0.5 * a) }
  R[axis] = Math.sin(0.5 * a)
  const N = {
    x: axis === 'z' ? -Math.sin(a) : 0,
    y: Math.cos(a),
    z: axis === 'x' ? Math.sin(a) : 0,
  }
  const H = (d) => ({ x: d * N.x, y: d * N.y, z: d * N.z })
  bed.incline = N
  floor.setRotation(R)
  floor.setTranslation(H(-0.1))
  car.body.setRotation(R, true)
  car.body.setTranslation(H(1.15), true)
  car.body.setLinvel(
    {
      x: 0,
      y: axis === 'x' ? -18 * Math.sin(a) : 0,
      z: axis === 'x' ? 18 * Math.cos(a) : 18,
    },
    true,
  )
  world.step()
  let lift = 0,
    spin = 0,
    roll = 0,
    settle = 0,
    peak = 0,
    contact = 0,
    fail = 0
  const q = car.soil
  for (let i = 0; i < 165; i++) {
    const t = i < 47 ? step(0.8) : i < 71 ? step(0.79, steer, 0.45) : step(0.69)
    if (i > 40 && t.wheelsOnGround < 2) lift++
    if (i > 40 && t.rolledOver) fail++
    if (t.wheelsOnGround > 0) contact++
    if (q) {
      for (const w of q.wheels) {
        assert.ok(w.work >= 0 && w.load <= 3.2 && w.sink <= 0.114)
        peak = Math.max(peak, w.sink)
      }
      if (t.wheelsOnGround === 0) assert.equal(q.work, 0)
    }
    spin = Math.max(spin, Math.abs(t.slipAngle))
    roll = Math.max(roll, Math.abs(t.rollAngle))
    assert.ok(Number.isFinite(roll + spin + t.speedKph + car.position.y))
    settle = t.speedKph
  }
  assert.ok(contact > 90)
  slumps += bed.avalanche?.totals.launched || 0
  destroy()
  runs++
  return [
    lift,
    fail,
    Math.round(roll * 57.3),
    Math.round(peak * 1e3),
    Math.round(spin * 57.3),
    Math.round(settle),
  ]
}
const rows = []
for (const car of ['wagon', 'pickup', 'buggy', 'moto'])
  for (const axis of ['z', 'x']) {
    const pairs = []
    for (const grade of [15, 28, 42]) {
      let flags = 0,
        air = 0,
        roll = 0,
        cut = 0,
        slip = 0,
        delta = 0
      for (const soft of [0.36, 0.9]) {
        const a = bank(car, soft, grade, axis, 1, 0.38)
        const b = bank(car, soft, grade, axis, axis === 'x' ? 1 : -1, -0.38)
        flags += +(a[1] > 0) + +(b[1] > 0)
        air = Math.max(air, a[0], b[0])
        roll = Math.max(roll, a[2], b[2])
        cut = Math.max(cut, a[3], b[3])
        slip = Math.max(slip, a[4], b[4])
        delta = Math.max(delta, Math.abs(a[5] - b[5]))
      }
      pairs.push([grade, flags, air, roll, cut, slip, delta].join('/'))
      rows.push({ car, axis, grade, flags, air, roll, cut, slip, delta })
    }
    console.log(car, axis === 'x' ? 'down' : 'across', pairs.join(' '))
  }
if (!stock) {
  assert.equal(runs, 96)
  console.log('Surface releases', slumps)
  assert.ok(slumps > 0)
  assert(
    rows.every(
      (r) => r.flags === 0 && r.delta < 2 && r.cut > 0 && r.cut <= 114,
    ),
  )
}
console.log(
  'Incline checks',
  runs,
  'rollovers',
  rows.reduce((n, b) => b.flags + n, 0),
)
