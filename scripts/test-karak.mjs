import assert from 'node:assert/strict'
import { KarakRun } from '../src/karak-run.js'
const sample = {
  x: 0,
  z: 0,
  heading: 0,
  roll: 0,
  pitch: 0,
  speed: 14,
  slip: 0,
  impact: 0,
  airborne: false,
}
const ready = new KarakRun()
ready.advance(15, sample)
assert.equal(ready.time, 0)
assert.equal(ready.status, 'ready')
assert.equal(ready.percent, 100)
for (const hz of [20, 30, 60, 120]) {
  const r = new KarakRun()
  r.start()
  r.x = 0
  r.z = 0
  for (let i = 1; i <= 60 * hz + 1; i++)
    r.advance(1 / hz, { ...sample, x: (i * 14) / hz })
  assert.equal(r.time, 60)
  assert.ok(Math.abs(r.distance - 840) < 0.01)
  assert.equal(r.percent, 100)
  assert.equal(r.status, 'timeout')
  const end = JSON.stringify(r)
  r.advance(0.25, { ...sample, flipped: true })
  assert.equal(JSON.stringify(r), end)
  const drift = new KarakRun()
  drift.start()
  for (let i = 0; i < hz * 40; i++) {
    drift.advance(1 / hz, {
      ...sample,
      heading: (i * 1.45) / hz,
      slip: 0.86,
      roll: 0.48,
    })
    if (drift.status === 'empty') break
  }
  assert.equal(drift.status, 'empty')
  assert.equal(drift.percent, 0)
  assert.ok(drift.time > 1 && drift.time < 20)
}
const r = new KarakRun()
r.start()
r.advance(0.1, sample)
r.advance(0.1, { ...sample, x: 900 })
assert.equal(r.distance, 0)
r.relocate()
r.advance(0.1, { ...sample, x: 905 })
assert.equal(r.distance, 0)
r.advance(0.1, { ...sample, x: 906 })
assert.equal(r.distance, 1)
for (let i = 0; i < 12; i++)
  r.advance(0.1, { ...sample, x: 906, airborne: true })
r.advance(0.1, { ...sample, x: 907, impact: 0.9 })
assert.ok(r.percent < 100 && r.percent > 0)
r.advance(0.05, { ...sample, x: 907, roll: Math.PI })
assert.equal(r.status, 'empty')
const wrap = new KarakRun()
wrap.start()
wrap.advance(0.03, { ...sample, heading: Math.PI - 0.001 })
wrap.advance(0.03, { ...sample, heading: 0.001 - Math.PI })
assert.equal(wrap.percent, 100)
wrap.time = 59.95
wrap.advance(0.1, { ...sample, x: 2 })
assert.equal(wrap.time, 60)
assert.ok(Math.abs(wrap.distance - 1) < 0.0001)
console.log(
  'Verified Karak timing, distance, drift, landing, rollover, teleport and final scores.',
)

// A flat controlled route isolates pace from the terrain and drivetrain.
for (const course of [false, true])
  for (const hz of [20, 30, 60, 120]) {
    const start = () => {
      const r = new KarakRun(course)
      r.start()
      r.x = r.z = 0
      return r
    }
    function drive(r, seconds, speed, fields = {}) {
      for (let i = 0; i < seconds * hz && r.status === 'running'; i++) {
        const x = r.x + speed / hz
        r.advance(1 / hz, { ...sample, x, speed, progress: x, ...fields })
      }
    }
    const slow = course ? 9 : 14,
      fast = course ? 15 : 22
    const steady = start(),
      reckless = start(),
      timed = start()
    drive(steady, 61, slow)
    assert.equal(steady.percent, 100)
    assert.equal(steady.score, steady.metres)
    drive(reckless, 61, fast)
    assert.equal(reckless.status, 'empty')
    assert.equal(reckless.bank, 0)
    assert.equal(reckless.topCause, 'speed')
    for (let i = 0; i < 12; i++) {
      drive(timed, 2, fast)
      drive(timed, 3, slow, { lift: true })
    }
    assert.equal(timed.status, 'timeout')
    assert.equal(timed.banks, 12)
    assert.equal(timed.bank, 12 * fast * 2)
    assert(timed.score > steady.score && timed.score > reckless.score)
    const collect = start()
    drive(collect, 1, fast)
    assert.equal(collect.multiplier, 2)
    assert.equal(collect.pending, fast)
    drive(collect, 2, fast)
    assert.equal(collect.multiplier, 3)
    const pot = 6 * fast - collect.rules.triple
    assert.equal(collect.pending, pot)
    drive(collect, 1, slow)
    assert.equal(collect.bank, pot)
    assert.equal(collect.pending, 0)
    drive(collect, 1, fast)
    assert.equal(collect.bank, pot)
    drive(collect, 1 / hz, fast, { flipped: true })
    assert.equal(collect.score, collect.metres + pot)
    assert.equal(collect.pending, 0)
    assert.equal(collect.lost, Math.floor(fast * (1 + 1 / hz)))
    assert.equal(collect.topCause, 'roll')
    const finish = start()
    finish.time = 59
    drive(finish, 1.2, fast)
    assert.equal(finish.status, 'timeout')
    assert.equal(finish.score, fast * 2)
    assert.equal(finish.pending, 0)
    const recover = start()
    drive(recover, 1, fast)
    recover.relocate()
    assert.equal(recover.pending, 0)
    assert.equal(recover.lost, fast)
    assert.equal(recover.bank, 0)
    const sharp = start()
    drive(sharp, 0.7, fast)
    sharp.advance(0.05, { ...sample, impact: 1 })
    const left = sharp.percent
    assert(left === 86 && sharp.event.reason === 'landing')
    drive(sharp, 1, fast, { impact: 1 })
    assert.equal(sharp.percent, left)
  }
console.log(
  'Verified 2×/3× bonuses, safe and risky lines, recoveries, grace interval and final sprint.',
)
import { parseChallenge, challengeCode } from '../src/karak-challenge.js'
for (const region of ['wadi', 'liwa', 'lahbab', 'badayer', 'fossilrock'])
  for (const score of [0, 7, 850, 1700, 5000]) {
    const code = challengeCode(region, score)
    assert.deepEqual(parseChallenge(code.toLowerCase()), { region, score })
  }
assert.deepEqual(parseChallenge(' W-٩٧٠ '), { region: 'wadi', score: 970 })
for (const invalid of [
  null,
  '<b>',
  'X-456',
  'L-599999',
  'F-4-2',
  'B--7',
  'L5.3',
])
  assert.equal(parseChallenge(invalid), null)
console.log('Verified offline challenge codes for all five terrains.')

import { KarakDuel } from '../src/karak-challenge.js'
const duel = new KarakDuel(137)
assert.equal(duel.target, 137)
assert.equal(duel.outcome(80), null)
duel.handOver(450)
assert.equal(duel.turn, 2)
assert.equal(duel.target, 450)
assert.equal(duel.outcome(450), 0)
assert.equal(duel.outcome(410), 1)
assert.equal(duel.outcome(451), 2)
duel.handOver(440)
assert.equal(duel.turn, 1)
assert.equal(duel.target, null)
duel.handOver(0)
assert.equal(duel.outcome(1), 2)
duel.solo()
assert.equal(duel.target, 137)
assert.equal(duel.turn, 0)
console.log(
  'Verified pass and play, draws, both winners, rematch and restoring an entered target.',
)

// Follow the same scaled distance / wall-clock split as the live chassis.
for (const course of [false, true]) {
  for (const hz of [20, 30, 60, 90, 120]) {
    const fast = course ? 15 : 22
    function step(r, speed = fast) {
      const physicsSeconds = r.scale / hz
      const x = r.x + physicsSeconds * speed
      r.advance(1 / hz, {
        ...sample,
        x,
        speed,
        physicsSeconds,
        progress: x,
        lift: speed < fast,
      })
    }
    const ride = new KarakRun(course)
    ride.start()
    ride.x = ride.z = 0
    while (ride.time < 5 && ride.scale > 0.5) step(ride)
    assert(ride.scale >= 0.46 - 0.000001 && ride.scale <= 0.5)
    assert.equal(ride.multiplier, 4)
    const speedLoad = 0.135 + 0.19 * ((fast * 3.6 - ride.rules.rush) / 40)
    const margin = (fast * (ride.risk - 0.73)) / speedLoad
    // Neither the pre-red metres nor the pre-3× metres count retroactively.
    assert(Math.abs(ride.redline - margin) < 1e-4)
    assert.equal(
      ride.pending,
      Math.floor(ride.streak * 2 - ride.rules.triple + ride.redline + 1e-8),
    )
    const t = ride.time
    while (ride.time < t + 0.4 - 1e-8) step(ride)
    assert(ride.distance < ride.time * fast - 2)
    const pot = ride.pending
    while (ride.time < t + 0.7 - 1e-8) step(ride, fast - 6)
    assert.equal(ride.scale, 1)
    assert.equal(ride.percent, 100)
    assert.equal(ride.bank, pot)
    assert.equal(ride.saves, 1)
    assert.equal(ride.peakBank, pot)
    assert.equal(ride.event.saved, true)
    while (ride.risk > 0.67 && ride.time < 8) step(ride, fast - 6)
    while (ride.risk < 0.83 && ride.time < 9) step(ride)
    assert(ride.wait > 0 && ride.risk >= 0.83)
    assert.equal(ride.focus, 0)
    const bank = ride.bank
    while (!ride.spills && ride.time < 12) step(ride)
    assert.equal(ride.percent, 86)
    assert.equal(ride.bank, bank)
    assert.equal(ride.pending, 0)
    assert.equal(ride.redline, 0)
    assert.equal(ride.event.type, 'spill')
    assert(ride.event.amount > 0)
    assert.equal(ride.splash, 1)
    assert.equal(Math.abs(ride.splashSide), 1)
    const side = ride.splashSide
    ride.tilt = -ride.tilt
    step(ride, fast - 6)
    assert.equal(ride.splashSide, side)
    assert(ride.splash > 0 && ride.splash < 1)
    ride.relocate()
    assert.equal(ride.surge, 0)
    assert.equal(ride.crest, 0)
  }
}
const sway = new KarakRun()
sway.start()
for (let i = 0; i < 20; i++)
  sway.advance(0.016, { ...sample, heading: i * 0.009, speed: i * 0.25 })
assert(sway.surge > 0.3 && sway.tilt > 0.05 && Math.abs(sway.crest) > 0.001)
for (let i = 0; i < 300; i++) sway.advance(0.016, sample)
assert(
  Math.max(Math.abs(sway.tilt), Math.abs(sway.surge), Math.abs(sway.crest)) <
    0.001,
)
console.log(
  'Verified 4× scoring, time dilation, cooldown, liquid response and spill direction at 20–120 Hz.',
)

import {
  localDate,
  dailyCode,
  dailyRoute,
  dailyVehicle,
  saveDaily,
  dailyRecord,
} from '../src/karak-calendar.js'
import { wadi, spacing, WadiProgress } from '../src/wadi.js'
assert.equal(localDate(Date.parse('2026-12-31T19:59:59.999Z')), '20261231')
assert.equal(localDate(Date.parse('2026-12-31T20:00:00.000Z')), '20270101')
assert.equal(dailyRoute('20250229'), null)
assert.equal(dailyRoute('20261301'), null)
assert.equal(dailyRoute('20260031'), null)
assert.equal(parseChallenge('D250229-125'), null)
assert.equal(parseChallenge('D261228-123456'), null)
assert.equal(dailyCode('20261231', -100), '')
assert.equal(dailyCode('20261230', 1e9), '')
assert.equal(dailyCode('20261230', 1.2), '')
assert.equal(dailyCode('20261229', 0), 'D261229-0')
assert.deepEqual(parseChallenge('d٢٦١٢٢٨-٧١٠'), {
  day: '20261228',
  region: 'wadi',
  score: 710,
})
const dates = Array.from({ length: 120 }, (_, i) =>
  localDate(Date.UTC(2026, 11, 28 + i)),
)
const regions = new Set(),
  startGates = new Set()
for (const d of dates) {
  const spec = dailyRoute(d)
  assert.deepEqual(spec, dailyRoute(d))
  const { region, start } = spec
  regions.add(region)
  assert.deepEqual(parseChallenge(dailyCode(d, 1255)), {
    day: d,
    region,
    score: 1255,
  })
  if (region !== 'wadi') continue
  startGates.add(start)
  const path = new WadiProgress()
  path.s = start * spacing
  path.next = start
  const startDistance = (path.high = wadi.distance(path.s))
  for (let i = 0; i < 120; i++) {
    const p = wadi.place(start * spacing + i)
    assert.equal(path.update(p.x, p.z, 16, 0.0625), null)
  }
  assert.equal(path.next, start + 2)
  assert(
    Math.abs(
      path.high -
        startDistance -
        (wadi.distance(start * spacing + 119) - startDistance),
    ) < 0.001,
  )
}
assert.equal(regions.size, 5)
assert.equal(startGates.size, 24)
const preferences = {
  vehicle: { body: 'buggy', paint: 'ochre' },
  tyrePressure: 'soft',
  dayCycle: true,
  haptics: true,
}
const saved = structuredClone(preferences)
dailyVehicle(preferences)
assert.equal(preferences.vehicle.body, 'wagon')
assert.equal(preferences.tyrePressure, 'mixed')
assert.equal(preferences.dayCycle, false)
preferences.haptics = false
assert.deepEqual(JSON.parse(JSON.stringify(preferences)), {
  ...saved,
  haptics: false,
})
const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
try {
  const items = new Map()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (k) => items.get(k), setItem: (k, v) => items.set(k, v) },
  })
  for (const d of dates) {
    for (const score of [600, 700, 650]) saveDaily(d, score)
    assert.deepEqual(dailyRecord(d), { day: d, best: 700, runs: 3 })
  }
  assert.equal(dailyRecord(dates[0]).runs, 0)
  assert.equal(dailyRecord(dates.at(-30)).runs, 3)
  assert.equal(items.size, 1)
  items.set(items.keys().next().value, '{bad')
  assert.equal(dailyRecord(dates[0]).best, 0)
} finally {
  if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor)
  else delete globalThis.localStorage
}
console.log(
  'Verified Dubai daily rollover, historical codes, all 24 Wadi starts and bounded local records.',
)
