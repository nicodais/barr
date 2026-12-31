import assert from 'node:assert/strict'
import { DeliveryRun, shiftBoard, distance } from '../src/delivery.js'
import {
  challengeCode,
  activeChallenge,
  highScore,
  saveShift,
} from '../src/karak-challenge.js'
import { TrailHunt, survey, huntLimits } from '../src/challenges.js'
import { deliveryStory, History } from '../src/recorder.js'
import { slideControl } from '../src/driving.js'
import { Line } from '../src/lines.js'

const still = {
  roll: 0,
  pitch: 0,
  speed: 0,
  across: 0,
  along: 0,
  hit: 0,
  health: 100,
}
function shift(board, change) {
  const r = new DeliveryRun(board)
  r.start()
  for (let i = 0; i < 8; i++) {
    const price = r.value
    r.step(1 / 60, still, r.target)
    assert.equal(r.event.cash, price + Math.min(150, 30 * i))
    if (change) r.choose()
    r.step(1 / 60, still, r.target)
  }
  return r
}
const midnight = Date.parse('2026-12-31T00:00:00+04:00')
const a = shift(shiftBoard(null, true, midnight), true)
const b = shift(shiftBoard(null, true, midnight + 86400000 - 1))
assert.equal(a.path, b.path)
assert.equal(a.score, b.score)
assert.notEqual(a.seed, shiftBoard(null, true, midnight - 1).seed)
assert.equal(activeChallenge('K-12-0-A'), null)
assert.equal(activeChallenge('K-12-4-O'), null)
assert.equal(activeChallenge('K-12-4-' + '0'.repeat(97)), null)
assert.equal(activeChallenge('K-٤٥٦').score, 456)
for (let seed = 1; seed <= 32; seed++) {
  const board = shiftBoard({ seed })
  assert.ok(
    board.offers.every(
      (c, i, list) =>
        !i || distance(board.shop, c) >= distance(board.shop, list[i - 1]),
    ),
  )
  board.first = board.offers[seed % 3]
  const r = shift(board, true)
  const replay = shift(
    shiftBoard(activeChallenge(challengeCode('delivery', r.score, r))),
  )
  assert.equal(replay.path, r.path)
  assert.equal(replay.score, r.score)
  assert.deepEqual(replay.target, r.target)
  const before = r.value
  r.step(1 / 60, { ...still, hit: 0.8 }, r.shop)
  assert.ok(r.spillCost > 0)
  assert.equal(before - r.value, r.spillCost)
}
const storage = new Map()
storage.setItem = storage.set.bind(storage)
storage.getItem = storage.get.bind(storage)
for (const region of Object.keys(huntLimits)) {
  const h = (x, z) => 7 * Math.sin(x / 12) * Math.cos(z / 17)
  const length = (pts) =>
    pts.reduce((n, p, i) => n + distance(p, pts[i - 1] || { x: 0, z: 0 }), 0)
  const stock = survey(region, h)
  assert(!stock.gold)
  for (let i = 1; i <= 8; i++) {
    const points = survey(region, h, i)
    assert(points.gold && points.length === 6)
    assert(Math.abs(length(points) / length(stock) - 1) <= 0.05)
    const r = new TrailHunt(region, points, storage)
    const visit = (p) => {
      for (let j = 0; j < 4; j++)
        r.update(
          0.02,
          { throttle: 1 },
          { speedKph: 40, wheelsOnGround: 4 },
          p,
          0,
        )
    }
    r.elapsed = 16
    visit(points.gold)
    assert.equal(r.bonus, 5)
    assert(!r.done && r.index === 0)
    for (const p of points) {
      r.elapsed += 11
      visit(p)
    }
    assert(r.done && r.record && r.saved)
    assert.equal(new TrailHunt(region, points, storage).previous, r.result)
    assert.equal(new TrailHunt(region, stock, storage).previous, null)
  }
}
function handbrake(
  slipAngle,
  forwardSpeed = 20,
  assist = true,
  brake = 0,
  body = 'wagon',
) {
  const input = { brake, handbrake: 1 }
  slideControl(input, { slipAngle, forwardSpeed }, assist, body)
  return input.handbrake
}
assert.equal(handbrake(0), 1)
assert(handbrake(0.4) < 1 && handbrake(0.4) > handbrake(0.7))
assert.equal(handbrake(0.4), handbrake(-0.4))
assert.equal(handbrake(0.7, -10), 1)
assert.equal(handbrake(0.7, 20, false), 1)
assert.equal(handbrake(0.7, 20, true, 1), 1)
assert.equal(handbrake(0.7, 20, true, 0, 'moto'), 1)
// A problematic western route used to run into an outcrop at (-380, -10).
const blocked = shiftBoard({ seed: 9848, path: '0' })
assert(blocked.onLane(-380, -10))
assert(!blocked.onLane(800, -112))
for (let seed = 1; seed <= 48; seed++) {
  const district = shiftBoard({ seed })
  for (const shop of district.cafes)
    for (const drop of district.customers)
      for (let i = 0; i <= 40; i++) {
        const x = shop.x + ((drop.x - shop.x) * i) / 40,
          z = shop.z + ((drop.z - shop.z) * i) / 40
        assert(district.onLane(x, z))
      }
}
const old = globalThis.localStorage
try {
  globalThis.localStorage = storage
  const d = shiftBoard(null, true, midnight)
  saveShift(blocked, 423)
  saveShift(d, 615)
  saveShift(d, 126)
  assert.equal(highScore('delivery', d), 615)
  assert.equal(highScore('delivery', blocked), 423)
  assert.equal(
    highScore('delivery', shiftBoard(null, true, midnight + 86400000)),
    0,
  )
} finally {
  if (old === undefined) delete globalThis.localStorage
  else globalThis.localStorage = old
}

const line = new Line()
for (let i = 0; i < 3; i++) line.closeCall()
const capped = line.points
line.closeCall()
assert(capped > 0 && line.points === capped)
const history = new History()
const story = deliveryStory(history)
const ring = history.frames
history.sample = (t, out) => {
  out.time = t
}
for (let i = 0; i < 600; i++) {
  history.count = 2
  history.frames[0].time = Math.max(0, i / 30 - 8)
  const f = history.frames[1]
  f.time = i / 30
  f.cup = { splash: i === 133 ? 1 : 0 }
  story.observe()
}
history.frames[1].position.x = 300
story.select()
assert.equal(history.frames, ring)
history.frames[1].position.x = 0
story.select()
assert(
  history.count >= 44 &&
    history.count <= 91 &&
    history.from < 4.45 &&
    history.to > 6,
)
story.restore()
assert.equal(history.frames, ring)
assert.equal(history.count, 2)
console.log(
  'Challenge routes, gold detours, controlled slides, close passes and local replay checks passed',
)
