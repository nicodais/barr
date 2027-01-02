import assert from 'node:assert/strict'
import { resolveObjectURL } from 'node:buffer'
import * as T from 'three/webgpu'
import {
  DeliveryRun,
  Dispatch,
  distance,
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
let seed = 98765
const random = () =>
  (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
const board = new Dispatch(random)
const run = new DeliveryRun(board)
assert.equal(deliveryDistrict({}).pois.length, 10)
// No physical kiosk in a refill lane or on any straight delivery line.
function checkKiosks({ cafes, customers }) {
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
}
checkKiosks({ cafes, customers })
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
// Real handoffs happen at the edge of the marker, not the café centre.
// Keep a mutable car object as in the physics loop and move it after each
// assignment to prove that neither the price nor the deadline follows it.
function close(actual, expected) {
  assert(Math.abs(actual - expected) < 1e-7, actual + ' != ' + expected)
}
function checkLeg(r, p, replacing = false) {
  const metres = Math.round(distance(p, r.target))
  const tenths = Math.max(0, 10 - r.delivered)
  assert.equal(r.leg.metres, metres)
  const allowance = ((7 + Math.ceil(metres / 16)) * tenths) / 10
  if (replacing) assert(r.leg.due > 0 && r.leg.due <= allowance)
  else assert.equal(r.leg.due, allowance)
  assert.equal(r.left, r.leg.due)
  assert.equal(r.progress, 1)
  assert.equal(r.secondsLeft, Math.ceil(r.left))
  assert.equal(r.tip, 2 * r.secondsLeft)
}
const openings = new Set(),
  coordinates = new Set(),
  routes = new Set()
for (let n = 0; n < 256; n++) {
  const dispatch = new Dispatch(random)
  checkKiosks(dispatch)
  const sites = [...dispatch.cafes, ...dispatch.customers]
  const district = deliveryDistrict({}, dispatch)
  assert.equal(district.pois.length, sites.length)
  for (const [i, s] of sites.entries()) {
    const poi = district.pois[i]
    assert.equal(poi.x, s.x + s.dx)
    assert.equal(poi.z, s.z + s.dz)
    assert(Math.max(Math.abs(poi.x), Math.abs(poi.z)) < 700)
    for (const other of sites) if (s !== other) assert(distance(s, other) > 170)
  }
  assert.equal(new Set(dispatch.offers).size, 3)
  assert(distance(dispatch.start, dispatch.first) <= 500)
  dispatch.first = dispatch.offers[n % 3]
  const pos = dispatch.start
  const r = new DeliveryRun(dispatch, pos)
  assert.equal(r.target, dispatch.first)
  assert.equal(pos.yaw, Math.atan2(r.target.x - pos.x, r.target.z - pos.z))
  openings.add([r.cafes.indexOf(r.shop), r.target.id].join())
  coordinates.add([pos.x, pos.z, r.target.x, r.target.z].join())
  checkLeg(r, pos)
  r.start()
  const shops = new Set(),
    drops = new Set()
  for (let i = 0; i < 10; i++) {
    const shop = r.shop,
      target = r.target
    routes.add([r.cafes.indexOf(shop), target.id].join())
    if (i % 4 === 0) shops.clear()
    if (i % 6 === 0) drops.clear()
    assert(!shops.has(shop) && !drops.has(target))
    shops.add(shop)
    drops.add(target)
    const fraction = (9 - i) / 10
    r.clock(Math.min(3, r.left * 0.5))
    const prior = r.score
    pos.x = target.x + 13
    pos.z = target.z - 4
    r.step(dt, still, pos, car)
    assert.equal(r.event.type, 'paid')
    assert.equal(r.score, prior + r.event.cash)
    assert.equal(r.delivered, i + 1)
    if (i === 9) {
      assert.equal(r.status, 'complete')
      assert.equal(r.target, null)
      assert.equal(r.left, 0)
      assert.equal(r.progress, 0)
      break
    }
    assert(r.target.cafe && r.target !== shop)
    checkLeg(r, pos)
    assert.equal(new Set(r.options.map((o) => o.place)).size, 3)
    assert(r.options.every((o) => o.place !== target))
    for (const o of r.options)
      close(o.due, ticket(r.pickup, o.place).due * fraction)
    const due = r.left,
      next = r.next,
      marked = r.target
    r.clock(due / 2)
    pos.x = shop.x
    pos.z = shop.z
    r.step(dt, still, pos, car)
    assert.equal(r.target, marked)
    assert.equal(r.tea, 0)
    for (let j = 0; j < 3; j++) r.choose()
    assert.equal(r.next, next)
    assert.equal(r.left, due / 2)
    close(r.progress, 0.5)
    pos.x = marked.x - 12
    pos.z = marked.z + 5
    r.step(dt, still, pos, car)
    assert.equal(r.target, next.place)
    assert.equal(r.order.fee, next.fee)
    checkLeg(r, pos)
  }
  const { shop, first } = dispatch
  dispatch.deal()
  assert(dispatch.shop !== shop && dispatch.first !== first)
}
assert.equal(openings.size, 24)
assert.equal(routes.size, 24)
assert(coordinates.size > 240)
// A partial cup advances difficulty even if it breaks the streak. A win
// pays the tenth order once and never opens another ring or countdown.
{
  const board = new Dispatch(random)
  const r = new DeliveryRun(board)
  r.start()
  for (let n = 1; n <= 10; n++) {
    if (n === 2) r.tea = 0.6
    r.clock(r.left - 0.01)
    assert.equal(r.secondsLeft, 1)
    const before = r.score
    r.step(dt, still, r.target, car)
    assert.equal(r.delivered, n)
    assert.equal(r.timePercent, 100 - 10 * n)
    assert(r.score > before)
    if (n === 2) assert.equal(r.streak, 0)
    if (n === 10) break
    const pickup = r.target
    r.step(dt, still, pickup, car)
    checkLeg(r, pickup)
  }
  const banked = r.score
  r.clock(10)
  r.step(dt, still, r.target, car)
  assert.equal(r.status, 'complete')
  assert.equal(r.score, banked)
  assert.equal(r.delivered, 10)
  assert.equal(r.path.length, 10)
  const retry = new DeliveryRun(board)
  assert.equal(retry.timePercent, 100)
  checkLeg(retry, board.start)
}
// Allow a long recovery once. Repeatedly replacing the same lost fare
// cannot extend the shift, and successful delivery restores the allowance.
{
  const r = new DeliveryRun(new Dispatch(random))
  r.start()
  for (let i = 0; i < 160 && r.status === 'running'; i++) {
    const before = r.left
    r.clock(1)
    if (r.status !== 'running') break
    const from = r.shop
    r.step(dt, { ...still, rollover: true }, from, car)
    checkLeg(r, from, i > 0)
    const stop = r.target
    r.step(dt, still, stop, car)
    checkLeg(r, stop, i > 0)
    if (i > 0) assert(r.left <= Math.max(0, before - 1) + 1e-7)
    assert.equal(r.timePercent, 100)
  }
  assert.equal(r.status, 'timeout')
  assert.equal(r.delivered, 0)
}
const late = new DeliveryRun(new Dispatch(random))
late.start()
late.step(dt, still, late.target, car)
assert.equal(late.streak, 1)
const cash = late.score
late.clock(late.left)
assert.equal(late.progress, 0)
late.step(dt, still, late.target, car)
assert.equal(late.status, 'timeout')
assert.equal(late.score, cash)
assert(!late.order && !late.tip && !late.secondsLeft)
const early = new DeliveryRun(new Dispatch(random))
early.start()
const immediate = early.value
early.clock(1)
assert.equal(early.value, immediate - 2)
early.step(dt, { ...still, rollover: true }, early.shop, car)
checkLeg(early, early.shop)
assert.equal(early.left, early.leg.due)
assert.notEqual(early.target, early.shop)
assert(!early.order)
early.clock(1)
early.step(dt, { ...still, rolled: true }, early.target, car)
assert(!early.order)
early.step(dt, still, early.target, car)
assert(early.order && early.tea === 1)
for (let i = 0; i < 6; i++) {
  const prev = early.score
  early.clock(Math.min(6, early.left / 2))
  early.step(dt, still, early.target, car)
  assert.equal(early.replacements, 0)
  assert(early.score > prev && early.left === early.leg.due)
  early.clock(Math.min(5, early.left / 2))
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
assert.equal(targetFor({ karak: { run } }, null, [], at), board.first)
run.clock(120)
assert.equal(run.left, run.leg.due)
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
run.step(dt, still, run.target, car)
assert.equal(run.score, fare)
assert.equal(run.delivered, 1)
assert(run.left === run.leg.due && run.target.cafe)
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
run.clock(run.left + 0.1)
assert(run.value < full)
run.clock(200)
assert.equal(run.status, 'timeout')
assert.equal(run.left, 0)
run.step(dt, still, run.target, car)
assert.equal(run.score, fare)

function fall(normal, speed = 11, pose = q) {
  const w = new Wear()
  const v = { x: 0, y: -speed, z: 22 }
  for (let i = 0; i < 54; i++)
    w.step(dt, v, q, { ...still, airborne: true }, [])
  w.step(dt, v, pose, still, [normal])
  return w
}
const matched = fall({ ...surface, normalY: 0.8944, normalZ: 0.4472 })
assert.equal(matched.health, 100)
assert(matched.clean)
const hard = fall(surface)
assert(hard.health < 90 && hard.shocks > 0 && hard.hit > 0.65)
// Landing damage depends on speed into the sand. Keep Karak's jolt
// telemetry even when a bump is too small to affect the suspension.
const banked = { x: 0, y: 0, z: 0.5, w: Math.sqrt(0.75) }
for (const pose of [q, banked]) {
  const soft = fall(surface, 8, pose)
  assert.equal(soft.health, 100)
  assert.equal(soft.part, '')
  assert.equal(soft.notice, 0)
  assert(soft.hit > 0.32)
}
assert.equal(hard.shocks, 11)
assert(fall(surface, 11, banked).shocks > hard.shocks)
assert.equal(fall(surface, 22).shocks, 25)
const crash = new DeliveryRun(new Dispatch(random))
crash.start()
crash.step(dt, hard, at, hard)
assert(crash.percent < 90 && crash.event.reason === 'landing')
const inverted = { x: 0, y: 0, z: 1, w: 0 }
{
  const stop = { x: 0, y: 0, z: 0 }
  const strike = (z) => {
    const w = new Wear()
    for (let i = 0; i < 60; i++) w.step(dt, { ...stop, z }, q, still, [surface])
    w.step(dt, stop, q, still, [surface])
    return w
  }
  const tap = strike(6)
  assert(tap.crash && tap.hit > 0 && !tap.notice)
  assert.equal(tap.health, 100)
  assert.equal(tap.power, 1)
  const light = strike(12)
  assert.equal(light.motor, 9)
  light.step(dt, stop, inverted, still, [])
  assert(light.rollover)
  assert.equal(light.shell, 9)
  assert.equal(light.health, 82)
  const heavy = strike(35)
  assert.equal(heavy.motor, 34)
  heavy.step(dt, stop, inverted, still, [])
  assert(heavy.rollover)
  assert.equal(heavy.health, 66)
  for (let i = 0; i < 40; i++) heavy.step(dt, stop, q, still, [surface])
  heavy.step(dt, stop, inverted, still, [])
  assert.equal(heavy.health, 48)
  const repaired = strike(35)
  repaired.repair()
  repaired.step(dt, stop, inverted, still, [])
  assert.equal(repaired.health, 82)
}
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
assert.equal(crash.status, 'running')
assert(crash.towing && !crash.order && !crash.tea)
assert.equal(crash.lost, 1)
const tow = new DeliveryRun(new Dispatch(random))
tow.start()
tow.step(dt, still, tow.target, car)
const paid = tow.score
assert(paid > 0 && tow.streak === 1)
const stop = tow.target,
  timeBeforeTow = tow.left,
  nextOrder = tow.next
tow.tow()
tow.choose()
tow.clock(5)
tow.resume(at)
assert.equal(tow.target, stop)
assert.equal(tow.left, timeBeforeTow - 5)
assert.equal(tow.next, nextOrder)
assert.equal(tow.lost, 0)
tow.step(dt, still, stop, car)
const balance = tow.left,
  cancelled = tow.target
tow.step(dt, still, cancelled, hard)
tow.step(dt, still, cancelled, hard)
tow.clock(5)
assert.equal(tow.left, balance - 5)
assert.equal(tow.lost, 1)
assert.equal(tow.streak, 0)
assert.equal(tow.target, null)
tow.resume(at)
assert(tow.target.cafe && !tow.towing)
assert.equal(tow.score, paid)
assert(tow.options.every((o) => o.place !== cancelled))
checkLeg(tow, at)
assert.equal(tow.timePercent, 90)
const buzzer = new DeliveryRun(new Dispatch(random))
buzzer.start()
buzzer.clock(buzzer.left - 2)
buzzer.tow()
buzzer.clock(5)
buzzer.resume(at)
assert.equal(buzzer.status, 'timeout')
assert.equal(buzzer.left, 0)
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
  'Karak 256 districts, 24 routes, single countdown, ten-drop finish, deliveries, slosh, scoring, time, repair, damage and slope-matched landings passed',
)

// Cache and upload only coachwork touched by a new dent. Overlapping
// patches still use pristine positions and restore byte-for-byte.
{
  const car = new T.Group()
  const panels = [
    [0, 1, 0],
    [0, 0.2, 2],
    [0, -1, 0],
    [0, 0.24, 0],
    [0, 1, 2],
  ]
  const parts = panels.map(([x, y, z]) => {
    const m = new T.Mesh(new T.BoxGeometry(0.1, 0.1, 0.1).translate(x, y, z))
    car.add(m)
    return m.geometry.attributes.position
  })
  const initial = parts.map((p) => p.version)
  const versions = () => parts.map((p, i) => p.version - initial[i])
  const before = parts.map((p) => p.array.slice())
  const bend = coachwork(car)
  const wear = new Wear()
  wear.hitPart('shell', 16)
  bend(wear)
  assert.deepEqual(versions(), [1, 0, 0, 0, 1])
  wear.hitPart('motor', 14)
  bend(wear)
  bend(wear)
  assert.deepEqual(versions(), [1, 1, 0, 0, 2])
  wear.hitPart('shocks', 27)
  bend(wear)
  assert.deepEqual(versions(), [1, 1, 1, 0, 2])
  const bent = parts.map((p) => p.array.slice())
  wear.repair()
  bend(wear)
  assert.deepEqual(versions(), [2, 2, 2, 0, 3])
  assert.deepEqual(
    parts.map((p) => p.array),
    before,
  )
  wear.hitPart('shocks', 27)
  wear.hitPart('motor', 14)
  wear.hitPart('shell', 16)
  bend(wear)
  assert.deepEqual(
    parts.map((p) => p.array),
    bent,
  )
}

// Two impacts before a visible draw must reach the same GPU buffer, even
// when the distant panel and the nose belong to one large mesh.
{
  const car = new T.Group()
  const geo = new T.BufferGeometry()
  const xyz = new Float32Array(65540 * 3)
  xyz.set([0.1, 1.2, -0.3], 6)
  xyz.set([0.31, -0.24, 1.68], 65537 * 3)
  const p = new T.BufferAttribute(xyz, 3)
  const original = xyz.slice()
  geo.setAttribute('position', p)
  car.add(new T.Mesh(geo))
  const dent = coachwork(car)
  const wear = new Wear()
  wear.hitPart('shocks', 7)
  dent(wear)
  assert.notEqual(xyz[65537 * 3 + 1], original[65537 * 3 + 1])
  assert.deepEqual(p.updateRanges, [{ start: 65537 * 3, count: 3 }])
  wear.hitPart('shell', 9)
  dent(wear)
  assert.notEqual(xyz[7], original[7])
  assert.deepEqual(p.updateRanges, [{ start: 6, count: 65536 * 3 }])
  p.clearUpdateRanges()
  wear.hitPart('motor', 12)
  dent(wear)
  assert.deepEqual(p.updateRanges, [{ start: 65537 * 3, count: 3 }])
  assert.notEqual(xyz[65537 * 3 + 2], original[65537 * 3 + 2])
  wear.repair()
  dent(wear)
  assert.deepEqual(xyz, original)
  assert.deepEqual(p.updateRanges, [{ start: 6, count: 65536 * 3 }])
}
