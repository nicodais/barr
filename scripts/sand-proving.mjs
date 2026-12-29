// Offline driving sweep. Hold the entry speed and controls identical while
// changing only the car, surface, tyre pressure and direction of the turn.
import { lab } from './vehicle-lab.mjs'
import { instrument } from './lab-bed.mjs'
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const stock = process.argv.includes('--stock')
const full = process.argv.includes('--full')
const make = await lab(stock)
const tests = []
const range = (values) =>
  full ? values : [values[Math.floor(values.length / 2)]]
for (const type of ['wagon', 'pickup', 'buggy', 'moto']) {
  for (const soft of [0, 0.24, 0.5, 0.9])
    for (const pressure of [0, 0.5, 1]) {
      for (const entry of range([11, 22, 32]))
        for (const sign of full ? [-1, 1] : [1]) {
          const config = { type, soft, pressure, entry, sign }
          const { car, bed, step, advance, destroy } = make({
            ...config,
            attach: stock ? null : instrument,
          })
          advance(100)
          car.body.setLinvel({ x: 0, y: 0, z: entry }, true)
          let speed = 0,
            slip = 0,
            roll = 0,
            air = 0,
            drag = 0,
            fall = 0,
            depth = 0,
            cut = 0,
            spread = 0,
            exit = 0,
            bank = 0,
            tail = 0,
            catchTime = 0,
            maxYaw = 0
          let wheels = 4
          for (let i = 0; i < 214; i++) {
            const t =
              i < 12
                ? step(0.85)
                : i < 48
                  ? step(0.96, 0.51 * sign, 0.32)
                  : i < 69
                    ? step(0.84, 0.16 * sign)
                    : i < 83
                      ? step(0.58, -0.3 * sign)
                      : step(0.85)
            const s = car.soil
            if (t.wheelsOnGround !== 4) air++
            if (t.rolledOver) fall++
            wheels = Math.min(wheels, t.wheelsOnGround)
            slip = Math.max(slip, Math.abs(t.slipAngle))
            depth = Math.max(depth, ...car.sandSink)
            spread = Math.max(
              spread,
              Math.abs(car.sandSink[0] - car.sandSink[1]),
            )
            roll = Math.max(roll, Math.abs(t.rollAngle))
            maxYaw = Math.max(maxYaw, Math.abs(car.body.angvel().y))
            if (s) {
              assert.ok(
                s.work >= -1e-6 && Number.isFinite(s.work),
                'Contact added energy',
              )
              drag = Math.max(drag, s.drag)
              bank = Math.max(bank, s.bank)
              for (const w of s.wheels) cut = Math.max(cut, w.cut)
            }
            if (i === 48) speed = t.speedKph
            if (i === 83) exit = t.speedKph
            if (i > 83 && Math.abs(t.slipAngle) > 0.075)
              catchTime = (i - 83) / 60
            if (i === 213) tail = t.speedKph
          }
          const row = {
            ...config,
            speed,
            slip,
            roll,
            depth,
            spread,
            drag,
            bank,
            exit,
            tail,
            catchTime,
            air,
            wheels,
            fall,
            cut,
            maxYaw,
            marks: bed.marks.size,
          }
          for (const [key, value] of Object.entries(row))
            if (typeof value === 'number') {
              assert.ok(Number.isFinite(value), key + ' diverged')
              row[key] = +value.toFixed(5)
            }
          tests.push(row)
          destroy()
        }
    }
  console.log(type, tests.length, 'completed')
}
console.log(
  'Test count',
  tests.length,
  'rollovers',
  tests.filter((o) => o.fall).length,
  'air',
  tests.filter((o) => o.air).length,
  'slow catch',
  tests.filter((o) => o.catchTime >= 2).length,
)
writeFileSync(process.argv[2], JSON.stringify(tests))
