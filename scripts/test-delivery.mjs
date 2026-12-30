import assert from 'node:assert/strict'
import { resolveObjectURL } from 'node:buffer'
import * as T from 'three/webgpu'
import {
  DeliveryRun,
  deliveryDistrict,
  customers,
  cafes,
  radius,
  ticket,
} from '../src/delivery.js'
import { Wear, coachwork } from '../src/vehicle-wear.js'
import { challengeCode, parseChallenge } from '../src/karak-challenge.js'
import { targetFor } from '../src/minimap.js'
import { solidLandmark } from '../src/scenery-contacts.js'
import { scoreImage } from '../src/karak-card.js'

// The previous image may finish loading after a retry, or even after the
// next shift's result has loaded. Exercise both orders and decode failure.
{
  const result = {
    replaceChildren(img) {
      this.current = img
    },
  }
  const blob = new Blob(['card'], { type: 'image/png' })
  const previous = { naturalWidth: 1080 },
    fresh = { naturalWidth: 1080 }
  const stale = scoreImage(result, previous, blob)
  stale.clear()
  assert(resolveObjectURL(previous.src))
  const card = scoreImage(result, fresh, blob)
  fresh.onload()
  assert(resolveObjectURL(card.url))
  previous.onload()
  assert.equal(resolveObjectURL(previous.src), undefined)
  assert.equal(result.current, fresh)
  card.clear()
  card.clear()
  assert.equal(resolveObjectURL(card.url), undefined)
  const broken = { naturalWidth: 0 }
  const pending = scoreImage(result, broken, blob)
  pending.clear()
  broken.onerror()
  assert.equal(resolveObjectURL(pending.url), undefined)
  assert.equal(result.current, fresh)
}

const dt = 1 / 60
const still = { roll: 0, pitch: 0, speed: 0, across: 0, along: 0, hit: 0 }
const q = { x: 0, y: 0, z: 0, w: 1 }
const surface = { contact: true, normalX: 0, normalY: 1, normalZ: 0 }
const velocity = { x: 0, y: 0, z: 33 }
const at = { x: -40, z: 0 }
const car = new Wear()
const run = new DeliveryRun()
assert.equal(deliveryDistrict({}).pois.length, 10)
// No physical kiosk in a refill lane or on any straight delivery line.
for (const shop of cafes) {
  assert(Math.hypot(shop.dx, shop.dz) > radius + 4)
  for (const from of cafes)
    for (const to of customers) {
      const x = shop.x + shop.dx - from.x,
        z = shop.z + shop.dz - from.z
      const dx = to.x - from.x,
        dz = to.z - from.z
      const t = Math.max(
        0,
        Math.min(1, (x * dx + z * dz) / (dx * dx + dz * dz)),
      )
      assert(Math.hypot(x - dx * t, z - dz * t) > 10)
    }
}
for (const place of deliveryDistrict({}).pois) {
  const { contacts, cafe } = place.service
  assert(contacts.length)
  if (cafe) continue
  const c = customers.find((c) => c.id === place.id)
  const rail = contacts[0]
  assert(solidLandmark(place.id, rail))
  assert(
    Math.hypot(place.x + rail.x - c.x, place.z + rail.z - c.z) > radius + 2,
  )
}
const early = new DeliveryRun()
early.start()
const immediate = early.value
early.clock(1)
assert.equal(early.value, immediate - 2)
early.step(dt, { ...still, rollover: true }, cafes[0], car)
assert(!early.order)
early.clock(1)
early.step(dt, { ...still, rolled: true }, cafes[0], car)
assert(!early.order)
early.step(dt, still, cafes[0], car)
assert(early.order && early.tea === 1)
for (let i = 0; i < 6; i++) {
  const prev = early.score
  early.clock(6)
  early.step(dt, still, early.target, car)
  assert(early.score > prev && early.left <= 90)
  early.clock(5)
  early.step(dt, still, early.target, car)
}
assert.equal(early.multiplier, 2)
assert.equal(early.bestStreak, 6)
assert.equal(early.average, 100)
assert.deepEqual(parseChallenge(challengeCode('delivery', 940)), {
  region: 'delivery',
  score: 940,
})
assert.equal(parseChallenge('K-٩٣٠').score, 930)
assert.equal(new Set(customers.map((p) => p.id)).size, 6)
for (const c of cafes)
  for (const p of customers) {
    const o = ticket(c, p)
    assert(o.due > 9 && o.metres > radius * 2 && o.fee > 0)
  }
assert.equal(targetFor({ karak: { run } }, null, [], at), customers[0])
run.clock(120)
assert.equal(run.left, 60)
run.start()
for (let i = 0; i < 480; i++) {
  run.clock(dt)
  car.step(dt, velocity, q, still, [surface])
  run.step(dt, car, at, car)
}
assert.equal(run.percent, 100)
assert.equal(run.risk, 0)
assert.equal(car.health, 100)
const fare = run.value
const left = run.left
run.step(dt, still, run.target, car)
assert.equal(run.score, fare)
assert.equal(run.delivered, 1)
assert(run.left > left && run.target.cafe)
assert.equal(run.percent, 0)
const next = run.next
run.choose()
assert.notEqual(run.next, next)
const choice = run.next.place
run.step(dt, still, run.target, car)
assert.equal(run.target, choice)
assert.equal(run.percent, 100)
assert.equal(run.score, fare)
for (let i = 0; i < 100; i++) run.step(dt, { ...still, across: 1.72 }, at, car)
assert(run.percent < 100 && run.percent > 0)
run.step(dt, { ...still, rollover: true, hit: 1 }, at, car)
assert.equal(run.order, null)
assert.equal(run.lost, 1)
assert.equal(run.score, fare)
assert.equal(run.streak, 0)
const shop = run.target
run.step(dt, still, shop, car)
car.hitPart('shocks', 23)
const before = run.left
for (let i = 0; i < 60; i++) run.step(dt, still, shop, car)
assert.equal(car.health, 100)
assert.equal(run.left, before - 4)
const full = run.value
run.clock(run.remaining + 0.1)
assert(run.value < full)
run.clock(200)
assert.equal(run.status, 'timeout')
assert.equal(run.left, 0)
run.step(dt, still, run.target, car)
assert.equal(run.score, fare)

function fall(normal) {
  const w = new Wear()
  const v = { x: 0, y: -11, z: 22 }
  for (let i = 0; i < 54; i++)
    w.step(dt, v, q, { ...still, airborne: true }, [])
  w.step(dt, v, q, still, [normal])
  return w
}
const matched = fall({ ...surface, normalY: 0.8944, normalZ: 0.4472 })
assert.equal(matched.health, 100)
assert(matched.clean)
const hard = fall(surface)
assert(hard.health < 90 && hard.shocks > 0 && hard.hit > 0.65)
const crash = new DeliveryRun()
crash.start()
crash.step(dt, hard, at, hard)
assert(crash.percent < 90 && crash.event.reason === 'landing')
const inverted = { x: 0, y: 0, z: 1, w: 0 }
hard.step(dt, velocity, inverted, { ...still, airborne: true }, [])
assert(hard.rollover && hard.shell > 0)
const damage = hard.health
for (let i = 0; i < 150; i++) hard.step(dt, velocity, inverted, still, [])
assert(!hard.rollover && hard.health === damage)
for (let i = 0; i < 50; i++) hard.step(dt, velocity, q, still, [surface])
hard.step(dt, { x: 0, y: 0, z: 0 }, q, still, [surface])
assert(hard.motor > 0 && hard.power < 1)
hard.hitPart('motor', 100)
crash.step(dt, still, at, hard)
assert.equal(crash.status, 'wrecked')
const frame = new T.Group()
const body = new T.Mesh(new T.BoxGeometry(2, 2, 4))
frame.add(body)
const sculpt = coachwork(frame)
const positions = body.geometry.attributes.position.array
const pristine = positions.slice()
sculpt(hard)
assert.notDeepEqual(positions, pristine)
const bent = positions.slice()
sculpt(hard)
assert.deepEqual(positions, bent)
hard.repair()
sculpt(hard)
assert.deepEqual(positions, pristine)
assert.equal(hard.power, 1)
console.log(
  'Karak deliveries, slosh, scoring, time, repair, damage and slope-matched landings passed',
)
