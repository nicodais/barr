import assert from 'node:assert/strict'
import { loadMount } from '../src/load-feedback.js'
import { sandSound } from '../src/sound.js'
const force = { bank: 0.8, drag: 2.1, lateral: 2.3 }
const relax = { bank: 0, drag: 0, lateral: 0 }
const run = (hz) => {
  const tick = loadMount()
  let p
  for (let i = 0; i < hz / 2; i++) p = tick(1 / hz, force)
  const atSpeed = { ...p }
  assert.ok(p.drop > 0 && p.roll < 0 && p.sway < 0 && p.push > 0.13)
  for (let i = 0; i < hz / 10; i++) p = tick(1 / hz, relax)
  const release = { ...p }
  assert.ok(p.recoil < 0 && p.drop < atSpeed.drop)
  assert.equal(tick(1 / hz, force, true).roll, 0)
  assert.equal(tick(1 / hz, force, true).push, 0)
  return { atSpeed, release }
}
const a = run(30)
for (const hz of [20, 60, 90, 120]) {
  const b = run(hz)
  for (const k of ['atSpeed', 'release'])
    for (const j in a[k])
      assert.ok(Math.abs(b[k][j] - a[k][j]) < 1e-6, k + ' ' + j)
}
const param = () => ({
  value: 0,
  setTargetAtTime(x) {
    this.value = x
  },
})
const node = () => ({
  connect(o) {
    return o
  },
})
const levels = [],
  filters = []
const ctx = {
  currentTime: 0,
  createGain() {
    const gain = param()
    levels.push(gain)
    return { ...node(), gain }
  },
  createStereoPanner: () => ({ ...node(), pan: param() }),
  createBiquadFilter() {
    const frequency = param()
    filters.push(frequency)
    return { ...node(), frequency, Q: param() }
  },
}
const engine = {
  running: true,
  ctx,
  createNoiseSource() {
    return { ...node(), start() {} }
  },
}
const tyre = (work) => ({ work })
const soil = {
  ...force,
  work: 40,
  wheels: [tyre(17), tyre(2), tyre(18), tyre(3)],
}
const g = {
  audio: { engine },
  vehicle: {
    soil,
    telemetry: {
      speedKph: 84,
      slipAngle: 0.3,
      surfaceSoftness: 0.44,
      wheelsOnGround: 4,
    },
  },
}
const sound = sandSound(g)
sound(1 / 30, 0, false)
const bass = levels[2].value
assert.ok(levels[1].value > levels[0].value)
soil.wheels.reverse()
sound(1 / 30, 0, false)
assert.ok(levels[1].value < levels[0].value)
Object.assign(soil, relax)
for (let i = 0; i < 2700; i++) sound(1 / 30, 0, false)
assert.ok(levels[2].value < bass)
assert.equal(levels.length, 4)
assert.ok(filters.every((f) => f.value > 0 && Number.isFinite(f.value)))
sound(0, 0, true)
assert.ok(levels.every((f) => f.value === 0))
console.log(
  'Camera load and release at 20–120 Hz, spatial sand mix, audio voice bounds and mute passed',
)

import { sustainGrip } from '../src/load-feedback.js'
{
  const saved = globalThis.document
  globalThis.document = { hidden: false }
  const effects = []
  const pad = {
    playEffect(type, data) {
      assert.equal(type, 'dual-rumble')
      effects.push(data)
    },
  }
  const d = { sliding: true, on: true, busyUntil: 680, actuator: () => pad }
  const t = { speed: 22, forwardSpeed: 18, wheelsOnGround: 3 }
  for (let i = 0; i < 100; i++) sustainGrip(d, t, true, 0.63, 1, i * 10)
  assert.equal(effects.length, 3)
  assert.equal(effects[0].duration, 125)
  sustainGrip(d, t, true, 1, 1, 1200)
  assert.ok(effects[3].strongMagnitude > effects[0].strongMagnitude)
  d.actuator = () => null
  sustainGrip(d, t, true, 1, 1, 1500)
  d.actuator = () => pad
  sustainGrip(d, t, false, 1, 1, 1550)
  sustainGrip(d, { ...t, airborne: true }, true, 1, 1, 1700)
  sustainGrip({ ...d, on: false }, t, true, 1, 1, 2000)
  sustainGrip(d, t, true, 0.1, 1, 2300)
  globalThis.document.hidden = true
  sustainGrip(d, t, true, 0.85, 1, 2600)
  assert.equal(effects.length, 4)
  if (saved) globalThis.document = saved
  else delete globalThis.document
  console.log(
    'Sustained controller feedback respects impacts, load, disconnection, airtime and hidden tabs.',
  )
}
