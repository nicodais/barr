import assert from 'node:assert/strict'
import { sandRecovery } from '../src/sand-recovery.js'
const t = {
  speed: 8,
  wheelsOnGround: 4,
  pitchAngle: 0.03,
  rollAngle: 0.09,
  slipAngle: 0.05,
}
const throttle = { throttle: 1, brake: 0, handbrake: 0 }
const reverse = { throttle: 0, brake: 1, handbrake: 0 }
const flag = new Set()
flag.remove = (val) => flag.delete(val)
const rig = {
  input: { touch: { topLeft: { querySelector: () => ({ classList: flag }) } } },
  vehicle: {
    telemetry: t,
    recover(k) {
      return k
    },
    warpTo(x, z) {
      return x + z
    },
  },
  curPos: { x: 0, z: 0 },
  groundAt: () => 80,
}
const car = rig.vehicle,
  step = sandRecovery(rig)
function run(hz, reason, keep, change = {}, pedal = throttle, delay = 2) {
  Object.assign(rig, change)
  assert.equal(car.warpTo(1, 2), 3)
  assert(!flag.size)
  t.speed = 19
  for (let i = 0; i < hz * 10; i++) {
    rig.curPos.z = (i * 19) / hz
    rig.curPos.x = Math.sin(rig.curPos.z * 0.034)
    step(1 / hz, throttle)
  }
  t.speed = 0.06
  car.lastUprightPos = { ...rig.curPos }
  car.lastUprightYaw = 0
  for (let i = 0; i < hz * delay; i++) step(1 / hz, pedal)
  assert.equal(flag.has('pull-free'), keep || reason === 'rollover')
  const saved = car.lastUprightPos
  for (let i = 0; i < hz * 2; i++) step(1 / hz, { ...throttle, throttle: 0 })
  assert.deepEqual(car.lastUprightPos, saved)
  assert.equal(car.recover(reason), reason)
  assert(!flag.size)
  if (keep) {
    const d = rig.curPos.z - car.lastUprightPos.z
    assert(d > 7.96 && d < 10.9)
    assert(Math.cos(car.lastUprightYaw) < -0.99)
  } else assert.deepEqual(car.lastUprightPos, saved)
  for (const key of Object.keys(change)) delete rig[key]
}
for (const id of ['welcome', 'compass', null]) {
  const tip = {
    showing: id && { id },
    element: { textContent: 'Before' },
    dwell: 1,
  }
  run(30, 'manual', true, { firstRun: tip })
  if (id === 'welcome') {
    assert.match(tip.element.textContent, /Reset/)
    assert.equal(tip.dwell, 0)
  } else {
    assert.equal(tip.element.textContent, 'Before')
    assert.equal(tip.dwell, 1)
  }
}
for (const hz of [12, 20, 30, 60, 90, 120]) {
  run(hz, 'manual', true)
  run(hz, 'rollover', false)
  for (const mask of [
    { lap: {} },
    { race: {} },
    { expedition: {} },
    { challenge: {} },
    { karak: {} },
    { choosing: true },
    { extreme: { destroyed: true } },
    { sprint: { active: true } },
  ])
    run(hz, 'manual', false, mask)
  run(hz, 'manual', false, {}, throttle, 0.9)
  for (const key of ['brake', 'handbrake'])
    run(hz, 'manual', false, {}, { ...throttle, [key]: 1 })
  car.reverseRamp = 0.2
  run(hz, 'manual', false, {}, reverse)
  car.reverseRamp = 1
  run(hz, 'manual', true, {}, reverse)
  run(hz, 'manual', false, {}, { ...reverse, handbrake: 1 })
  car.reverseRamp = 0
}
// Short downhill run like the Badayer transmission line. The normal reset
// heading points directly uphill and rolls right back into the pylon.
function descent(cross, expected, change = {}, length = 11.25) {
  let samples = 0
  rig.groundAt = (x, z) => {
    samples++
    return x * cross - z * 0.55
  }
  car.warpTo(0, 0)
  Object.assign(
    t,
    {
      speed: 7.5,
      pitchAngle: -0.52,
      rollAngle: 0.31,
      wheelsOnGround: 4,
      slipAngle: 0.12,
    },
    change,
  )
  for (let z = 0; z <= length; z += 0.25) {
    Object.assign(rig.curPos, { x: 0, z })
    step(1 / 30, throttle)
  }
  car.reverseRamp = 1
  t.speed = 0.12
  for (let i = 0; i < 90; i++) step(1 / 30, reverse)
  assert.equal(samples, 0)
  assert.equal(flag.has('pull-free'), expected)
  car.recover()
  assert.equal(samples, expected ? 5 : 0)
  if (expected) {
    const yaw = car.lastUprightYaw
    assert(Math.abs(Math.sin(yaw) * cross - Math.cos(yaw) * 0.55) < 1e-9)
    assert(Math.cos(yaw) < 0)
    assert(rig.curPos.z - car.lastUprightPos.z >= 8)
  }
}
for (const slope of [-0.3, 0.3]) {
  descent(slope, true)
  descent(slope, false, { pitchAngle: 0.68 })
  descent(slope, false, { wheelsOnGround: 3 })
  descent(slope, false, { slipAngle: 0.34 })
  descent(slope, false, {}, 9)
}
console.log(
  'Sand recovery · blocked in drive or reverse, slope exits, brake, rollback, warp and event exclusions',
)
