import { lab } from './vehicle-lab.mjs'
import { instrument } from './lab-bed.mjs'
import assert from 'node:assert/strict'
const make = await lab()
for (const type of ['wagon', 'pickup', 'buggy', 'moto']) {
  const results = []
  for (const pressure of [0, 1]) {
    const { car, step, advance, destroy } = make({
      type,
      soft: 0.88,
      pressure,
      attach: instrument,
    })
    car.sandMode = true
    const soil = car.soil
    car.warpTo(6, 9, 0, 1.4)
    advance(142)
    let slow = soil.loosePocket
    const straight = car.position.x
    advance(109, 0.86)
    const speed = car.telemetry.speedKph
    const deviation = Math.abs(car.position.x - straight)
    assert.ok(slow > 0.17 && speed > 23 && deviation < 0.5, [
      type,
      pressure,
      slow,
      speed,
      deviation,
    ])
    let dug = 0,
      transfer = 0,
      bank = 0
    for (let n = 0; n < 122; n++) {
      step(0.74, n < 42 ? 0.45 : 0, n < 26 ? 0.3 : 0)
      dug = Math.max(dug, ...car.sandSink)
      transfer = Math.max(transfer, Math.abs(soil.transfer))
      bank = Math.max(bank, soil.bank)
      assert.ok(
        Number.isFinite(soil.drag) &&
          soil.drag >= 0 &&
          soil.churn >= 0 &&
          soil.churn <= 1.001,
      )
    }
    assert.ok(dug > 0.04 && bank > 0 && transfer > 0)
    car.warpTo(0, 0, 0, 5)
    assert.equal(
      soil.transfer +
        soil.belly +
        soil.compression +
        soil.churn +
        soil.loosePocket,
      0,
    )
    let hit = 0
    for (let i = 0; i < 122; i++) {
      step()
      hit = Math.max(hit, soil.compression)
    }
    results.push({ slow, speed, deviation, dug, transfer, hit })
    destroy()
  }
  assert.ok(results[0].slow < results[1].slow)
  console.log(
    type,
    JSON.stringify(results, (_, v) =>
      typeof v === 'number' ? +v.toFixed(4) : v,
    ),
  )
}
