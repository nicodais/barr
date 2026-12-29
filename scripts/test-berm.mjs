import assert from 'node:assert/strict'
import { driveWheel } from '../src/rotation.js'
import { moveBerm, releaseBerm } from '../src/berm.js'
import { lab } from './vehicle-lab.mjs'
import { instrument } from './lab-bed.mjs'

const cell = () => ({
  load: 1,
  press: 1,
  loose: 0.92,
  rotation: 0,
  treadSpeed: 0,
  rolling: false,
  forward: 22,
  side: 7,
  cut: 0.078,
  ground: 0,
  bank: 0.89,
  area: 0,
  face: 0,
})
function develop(w, n, grade = 0, soft = 0.9) {
  for (let k = 0; k < n; k++) {
    moveBerm(w, 1 / 60, soft, grade, 12, 6300, 0.42)
    assert.ok(w.ridge >= 0 && w.ridge <= 0.198)
    assert.ok(w.plough >= 0 && w.plough <= 1292)
    assert.ok(w.shed >= 0 && w.shed <= 1)
  }
  return w
}
const flat = develop(cell(), 20)
const downhill = develop(cell(), 20, -0.42)
const uphill = develop(cell(), 20, 0.42)
const trail = develop({ ...cell(), ground: -0.044 }, 20, 0, 0.5)
assert.ok(uphill.plough > flat.plough && flat.plough > downhill.plough)
assert.ok(downhill.plough > trail.plough)
const reverse = develop({ ...flat, side: -7 }, 1)
assert.ok(reverse.face === -1 && reverse.area < 0.25 * flat.area)
assert.equal(develop({ ...flat, press: 0 }, 1).ridge, 0)
assert.equal(develop({ ...flat, side: 0 }, 1).plough, 0)
assert.equal(develop({ ...flat }, 1, 0, 0).area, 0)
const rolled = cell()
driveWheel(rolled, 1 / 60, true, 0, 0, 0, 6300, 0.42)
assert.ok(Math.abs(rolled.treadSpeed - 22) < 0.01)
const powered = cell()
for (let i = 0; i < 18; i++)
  driveWheel(powered, 1 / 60, true, 6300, 0, 0, 6300, 0.42)
assert.ok(powered.treadSpeed > rolled.treadSpeed && powered.churn > 0)
const lock = cell()
for (let i = 0; i < 18; i++) driveWheel(lock, 1 / 60, true, 0, 0, 1, 6300, 0.42)
assert.equal(lock.treadSpeed, 0)
assert.equal(lock.brakeSlip, 1)
driveWheel(lock, 1 / 60, false, 5000, 0, 0, 6300, 0.42)
assert.ok(lock.treadSpeed > 0 && lock.churn === 0)
releaseBerm(lock)
console.log(
  'Wheel drive, coasting, brake lock, berm drainage and slip reversal passed.',
)

const spawn = await lab()
for (const type of ['wagon', 'pickup', 'moto', 'buggy', 'suhail']) {
  const { car, step, advance, destroy } = spawn({
    type,
    soft: 0.84,
    attach: instrument,
  })
  const wheels = car.soil.wheels
  advance(120)
  advance(16, 1)
  assert.ok(wheels[3].spinSlip > 0.08)
  advance(88, 1)
  const before = car.telemetry.speedKph
  advance(12, 0.74, 0.16, 1)
  const braked = wheels[3].treadSpeed
  assert.ok(before > 40 && wheels[1].treadSpeed > 6 && Math.abs(braked) < 1)
  advance(24, 0.83, 0.53, 0.41)
  let peak = 0,
    force = 0
  for (let i = 0; i < 45; i++) {
    step(0.7, i < 16 ? 0.12 : -0.19)
    for (const w of wheels) {
      peak = Math.max(peak, w.ridge)
      force = Math.max(force, w.plough)
      assert.ok(w.work >= 0 && Number.isFinite(w.rotation + w.turn + w.shed))
    }
  }
  assert.ok(peak > 0.015 && force > 2, type + ' did not load')
  advance(120, 0.41)
  assert.ok(car.soil.ridge < 0.024)
  car.recover('manual')
  assert.equal(car.soil.ridge, 0)
  assert.ok(wheels.every((w) => w.plough === 0 && w.turn === 0))
  destroy()
  console.log(
    type,
    'entry km/h',
    before.toFixed(1),
    'braked tread m/s',
    braked.toFixed(2),
    'ridge mm',
    Math.round(peak * 1000),
    'wall N',
    Math.round(force),
  )
}
