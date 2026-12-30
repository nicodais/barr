import assert from 'node:assert/strict'
import { DigitalDrive, controls, pedalGear } from '../src/driving.js'
import { autoTier, profile } from '../src/performance.js'
import { wadiBed } from '../src/wadi-bed.js'
import { Vector3 } from 'three/webgpu'

const telemetry = { forwardSpeed: 10, pitchAngle: 0 }
const full = { throttle: 1, brake: 0, handbrake: 0, steer: 1 }
for (const hz of [20, 30, 60, 120]) {
  const driver = new DigitalDrive()
  const hold = (cmd, frames, limit = 34) => {
    let out
    for (let j = 0; j < frames; j++) {
      out = { ...cmd }
      driver.apply(out, 1 / hz, telemetry, true, limit)
      for (const key of ['brake', 'throttle', 'steer'])
        assert(Math.abs(out[key]) <= 1)
    }
    return out
  }
  const tap = hold(full, Math.ceil(hz * 0.1))
  assert(tap.steer < 0.26 && tap.steer > 0 && tap.throttle < 0.1)
  const turn = hold(full, hz)
  assert(turn.steer > 0.72)
  const centred = hold({ ...full, steer: 0 }, Math.ceil(hz * 0.18))
  assert.equal(centred.steer, 0)
  const boost = hold(full, hz, 0)
  assert.equal(boost.throttle, 1)
  const brake = hold({ ...full, brake: 1 }, hz * 0.3)
  assert.equal(brake.throttle, 0)
  assert.equal(brake.brake, 1)
}
const analog = { ...full, throttle: 0.41, steer: -0.29 }
const input = {
  activeId: 'gamepad',
  vehicle: { ...analog },
  keyboard: {},
  update() {
    this.vehicle = { ...analog }
  },
}
const mock = {
  input,
  karak: { run: {}, readyHint() {} },
  vehicle: { telemetry },
  settings: { steeringAssist: true },
}
controls(mock, false)
input.update(1 / 30)
assert.deepEqual(input.vehicle, analog)
assert.equal(autoTier(4, 3, false), 'low')
assert.equal(autoTier(8, 2, true), 'low')
assert.equal(autoTier(8, 2, false), 'medium')
assert.equal(profile('high', {}, analog), analog)
const g = { terrain: { sand: {} }, rig: { update() {} } }
wadiBed(g)
const atlas = g.terrain.sand.uTrail.value
g.rig.update(null, new Vector3(0.3, 0.15, 0.93))
const version = atlas.version
g.rig.update(null, new Vector3(0.3, 0.15, 0.93))
assert.equal(atlas.version, version)
assert.equal(atlas.image.data.length, 524288)
assert(atlas.image.data.some((x, i) => i % 2 && x > 10))
console.log(
  'Verified steering ramps, speed pacing, gamepad passthrough, phone tiers and Wadi shading.',
)
import { pedalTransition, carvePedal } from '../src/driving.js'
{
  const c = pedalTransition('go', 'drift')
  assert.equal(c, 'carve')
  assert.equal(pedalTransition(c, 'drift'), c)
  assert.equal(pedalTransition(c, 'go'), 'go')
  assert.equal(pedalTransition(c, 'brake'), 'brake')
  assert.equal(pedalTransition('go', 'fast'), 'fast')
  assert.equal(pedalTransition('brake', 'drift'), 'drift')
  assert.equal(pedalTransition('drift', 'drift'), 'drift')
  for (const speed of [-8, 0, 3, 12, 25]) {
    for (const brake of [0, 1]) {
      const input = { throttle: 0, handbrake: 1, steer: -1, brake }
      carvePedal(input, { forwardSpeed: speed }, true)
      if (brake || speed <= 3) assert.equal(input.throttle, 0)
      else {
        assert.ok(input.throttle > 0.6 && input.throttle < 1)
        assert.ok(input.handbrake > 0.5 && input.handbrake < 0.8)
        assert.ok(input.steer < -0.5 && input.steer > -1)
      }
    }
  }
}

// Button braking uses the same fixed simulation clock at any display rate.
// The automatic Karak speed limiter can apply brake without a finger.
for (const hz of [20, 30, 60, 120]) {
  const dt = 1 / hz
  const car = { stoppedTimer: 0, reverseRamp: 0 }
  const brake = { buttonBrake: true, brake: 1, throttle: 0, handbrake: 0 }
  function tick(frames, speed = 0, command = brake, wheels = 4) {
    for (let i = 0; i < frames; i++) pedalGear(car, command, dt, speed, wheels)
  }
  tick(hz, 3)
  assert.equal(car.reverseRamp, 0)
  tick(Math.floor(hz * 0.14))
  assert.equal(car.reverseRamp, 0)
  tick(1, 0, { ...brake, buttonBrake: false })
  assert.equal(car.stoppedTimer, 0)
  tick(Math.ceil(hz * 0.23))
  assert(car.reverseRamp > 0 && car.reverseRamp < 1)
  tick(hz, -2)
  assert.equal(car.reverseRamp, 1)
  for (const cmd of [
    { buttonBrake: false },
    { throttle: 1 },
    { handbrake: 1 },
    { brake: 0 },
  ]) {
    tick(hz)
    assert.equal(car.reverseRamp, 1)
    tick(1, 0, { ...brake, ...cmd })
    assert.equal(car.reverseRamp, 0)
    assert.equal(car.stoppedTimer, 0)
  }
  tick(hz, 0, brake, 0)
  assert.equal(car.reverseRamp, 0)
  tick(hz, -1)
  assert.equal(car.reverseRamp, 1)
  tick(1, 2)
  assert.equal(car.reverseRamp, 0)
}
console.log(
  'Brake pedal · held reverse, tap, release, handbrake, throttle, airborne and automatic brake',
)
