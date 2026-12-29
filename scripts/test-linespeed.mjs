import { lab } from './vehicle-lab.mjs'
import { instrument } from './lab-bed.mjs'
import assert from 'node:assert/strict'
const spawn = await lab()
// Run the same car over the first and second pass, then return in the
// other direction. Use the track that was physically made on the first run.
for (const type of ['wagon', 'pickup', 'buggy', 'moto']) {
  const { car, bed, advance, step, destroy } = spawn({
    type,
    soft: 0.9,
    attach: instrument,
  })
  const rows = []
  for (const [offset, sign] of [
    [0, 1],
    [0, 1],
    [0, -1],
    [0.25, 1],
    [2.5, 1],
  ]) {
    car.warpTo(offset, sign > 0 ? 0 : 42, sign > 0 ? 0 : Math.PI)
    advance(112)
    car.body.setLinvel({ x: 0, y: 0, z: sign * 24 }, true)
    let drag = 0,
      drift = 0,
      packed = 0,
      roll = 0
    for (let i = 0; i < 95; i++) {
      const t = step(0.24)
      const s = car.soil
      drag += s.drag / 95
      packed += s.wheels.reduce((a, w) => a + w.packed, 0) / 380
      drift = Math.max(drift, Math.abs(car.position.x - offset))
      roll = Math.max(roll, Math.abs(t.rollAngle))
      assert(t.wheelsOnGround === 4 && !t.rolledOver)
    }
    rows.push(
      [drag, car.telemetry.speedKph, packed, drift, roll].map(
        (v) => +v.toFixed(4),
      ),
    )
  }
  const [first, second, back, cross, virgin] = rows
  for (const pass of [second, back]) {
    assert.ok(pass[0] < first[0] * 0.86)
    assert.ok(pass[1] > first[1])
    assert.ok(pass[2] > first[2] + 0.25)
  }
  for (const pass of rows) assert.ok(pass[3] < 0.025 && pass[4] < 0.01)
  if (type !== 'moto') assert.ok(second[0] < cross[0] && cross[0] < first[0])
  assert.ok(Math.abs(first[0] - virgin[0]) < 0.003)
  console.log(
    type,
    Math.round(100 * (1 - second[0] / first[0])) +
      '% less rolling resistance on the second pass',
  )
  destroy()
}
