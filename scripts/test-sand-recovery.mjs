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
for (const hz of [12, 20, 30, 60, 90, 120]) {
  run(hz, 'manual', true)
  run(hz, 'rollover', false)
  for (const mask of [
    { lap: {} },
    { race: {} },
    { karak: {} },
    { choosing: true },
    { extreme: { destroyed: true } },
    { sprint: { active: true } },
  ])
    run(hz, 'manual', false, mask)
  run(hz, 'manual', false, {}, throttle, 0.9)
  for (const key of ['brake', 'handbrake'])
    run(hz, 'manual', false, {}, { ...throttle, [key]: 1 })
}
console.log(
  'Sand recovery · blocked for 1.6 s, clear path, brake, rollback, warp and race exclusions',
)
