import assert from 'node:assert/strict'
import { sandFilm } from '../src/silt.js'
const roll = (hz, shear) => {
  const wheels = Array.from({ length: 4 }, () => ({
    contact: true,
    surfaceSoftness: 0.84,
  }))
  const clear = () => ({ root: { traverse() {} } })
  const soil = {
    wheels: wheels.map(() => ({
      pressure: 1,
      press: 1,
      bank: 0.84,
      shear,
      flow: 0.73,
    })),
  }
  const g = {
    photo: { active: false },
    view: clear(),
    vehicle: { wheels, soil },
  }
  const step = sandFilm(g)
  step(0)
  for (let i = 0; i < hz * 3; i++) step(1 / hz)
  const result = g.sandFilm.clone()
  for (const w of wheels) w.contact = false
  for (let i = 0; i < 20; i++) step(1 / hz)
  assert.ok(result.equals(g.sandFilm))
  for (const w of wheels) w.contact = true
  g.paused = true
  step(1)
  g.paused = false
  g.photo.active = true
  step(1)
  assert.ok(result.equals(g.sandFilm))
  g.view = clear()
  step(0)
  assert.equal(g.sandFilm.length(), 0)
  return result
}
const reference = roll(60, 1)
assert.ok(reference.x < reference.y && reference.w < 0.5)
for (const hz of [20, 30, 60, 90, 120]) {
  const t = roll(hz, -1)
  assert.ok(Math.abs(t.x - reference.y) < 1e-6)
  assert.ok(Math.abs(t.w - reference.z) < 1e-6)
}
console.log(
  'Sand film · loaded side, 20–120 Hz, in the air, paused, camera and vehicle change',
)
