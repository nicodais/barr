import assert from 'node:assert/strict'
import {
  StyleRush,
  TrailHunt,
  survey,
  onTrail,
  huntLimits,
  rushLimits,
  bestResult,
  bestKey,
} from '../src/challenges.js'
import { Line } from '../src/lines.js'

const t = {
  speedKph: 60,
  wheelsOnGround: 4,
  airborne: false,
  rolledOver: false,
}
const drive = { throttle: 0.8, brake: 0 }
const wait = { throttle: 0.01, brake: 0 }
const storage = new Map()
const local = {
  getItem: (key) => storage.get(key),
  setItem: (k, v) => storage.set(k, v),
}
const broken = {
  getItem() {
    throw Error('blocked')
  },
  setItem() {
    throw Error('full')
  },
}
for (const region in rushLimits) {
  const course = survey(region, (x, z) => 0.004 * x + Math.sin(0.03 * z))
  assert.deepEqual(
    survey(region, (x, z) => 0.004 * x + Math.sin(0.03 * z)),
    course,
  )
  assert.equal(course.length, 6)
  assert.equal(onTrail(region, 960, 960), false)
  for (const p of course) {
    assert.ok(onTrail(region, p.x, p.z))
    assert.ok(Math.hypot(p.x, p.z) < 750)
    for (const q of course)
      if (q !== p) assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > 60)
  }
  const [bronze, silver, gold] = huntLimits[region]
  assert.ok(bronze > silver && silver > gold && gold > 0)
  assert.ok(
    rushLimits[region].every((v, i, arr) => v > 0 && (!i || v > arr[i - 1])),
  )
  const r = new StyleRush(region, local)
  r.event({ type: 'bank', result: { air: 1 }, points: 900 })
  r.update(20, wait, t, { points: 0 })
  assert.equal(r.started, false)
  assert.equal(r.result, 0)
  r.update(1, drive, t, { points: 0 })
  r.event({ type: 'bank', result: { air: 1, carve: 5 }, points: 100 })
  assert.equal(r.left, 65)
  assert.equal(r.gained, 6)
  r.event({ type: 'bank', result: { air: 9, carve: 1, drift: 3 }, points: 100 })
  assert.equal(r.bonus, 9)
  assert.deepEqual(r.highs, { air: 9, drift: 3, carve: 5 })
  assert.equal(r.chains.length, 2)
  assert.equal(r.gained, 3)
  r.event({ type: 'lost', points: 300 })
  assert.equal(r.lost, 300)
  assert.equal(r.result, 200)
  r.update(68, drive, t, { points: 50 })
  assert.ok(r.extra && !r.done)
  r.event({ type: 'bank', result: { air: 10 }, points: r.limits[2] - 200 })
  r.update(1 / 120, drive, t, { points: 0 })
  assert.ok(r.done && r.record && r.medal === 3)
  r.event({ type: 'bank', result: {}, points: 1000 })
  assert.equal(r.chains[0].points, r.limits[2] - 200)
  assert.equal(r.highs.air, 10)
  assert.equal(r.result, r.limits[2])
  assert.equal(bestResult('bash', region, local), r.result)
  assert.equal(bestResult('roam', region, local), null)
  const fresh = new StyleRush(region, local)
  assert.equal(fresh.previous, r.result)
  fresh.update(60, drive, t, { points: 0 })
  assert.ok(fresh.done && !fresh.record && fresh.medal === 0)
  assert.equal(bestResult('bash', region, local), r.result)
}
{
  const r = new StyleRush('liwa', broken)
  r.update(0.25, drive, t, { points: 0 })
  for (let i = 0; i < 50; i++)
    r.event({ type: 'bank', result: {}, points: i + 1 })
  assert.deepEqual(
    r.chains.map((c) => c.points),
    [50, 49, 48, 47, 46],
  )
  assert.equal(r.banked, 50)
}
assert.ok(onTrail('fossilrock', -177, 520))
assert.ok(onTrail('liwa', -308, -100))
assert.ok(!onTrail('liwa', -308, -151))
assert.ok(onTrail('liwa', -308, -151, 33))
assert.ok(!onTrail('liwa', -368, -176))
for (const hz of [30, 60, 120]) {
  const rush = new StyleRush('liwa', broken)
  const line = new Line((e) => rush.event(e))
  line.base = 5500
  for (let i = 0; i < hz * 60; i++) rush.update(1 / hz, drive, t, line)
  assert.ok(rush.extra && !rush.done)
  for (let i = 0; i < hz * 5; i++) rush.update(1 / hz, drive, t, line)
  assert.ok(rush.done && !rush.result && !line.points)
  assert.equal(rush.lost, 5500)
  const other = new StyleRush('liwa', broken)
  other.update(60, drive, t, { points: 700 })
  other.event({ type: 'bank', points: 700, result: { air: 33 } })
  assert.equal(other.bonus, 0, 'no bonus time in overtime')
  other.update(0.01, drive, t, { points: 0 })
  assert.ok(other.done && other.record && !other.saved)
}
// Braking in the air, in a sideways slide or with the handbrake down
// must never force a bank. A steady foot brake does, including in overtime.
for (const hz of [30, 60, 120]) {
  const run = new StyleRush('liwa', broken)
  const line = new Line((e) => run.event(e))
  line.base = 500
  line.record.drift = 22
  const brake = { brake: 0.5 }
  const flat = { ...t, slipAngle: 0, rollAngle: 0 }
  for (const props of [
    { airborne: true },
    { wheelsOnGround: 1 },
    { slipAngle: 0.5 },
    { rollAngle: 1 },
  ]) {
    for (let i = 0; i < hz; i++)
      run.update(1 / hz, brake, { ...flat, ...props }, line)
    assert.equal(run.brakeHold, 0)
    assert.equal(run.result, 0)
  }
  for (let i = 0; i < hz; i++)
    run.update(1 / hz, { ...brake, handbrake: 1 }, flat, line)
  assert.equal(run.result, 0)
  for (let i = 0; i < Math.ceil(hz * 0.38) - 1; i++)
    run.update(1 / hz, brake, flat, line)
  assert.equal(run.result, 0)
  run.update(1 / hz, brake, flat, line)
  assert.equal(run.result, 500)
  assert.equal(run.cashouts, 1)
  assert.equal(run.bonus, 3)
  line.base = 250
  run.update(63 - run.elapsed, drive, flat, line)
  assert.equal(run.extra, true)
  for (let i = 0; i < hz; i++) run.update(1 / hz, brake, flat, line)
  assert.equal(run.cashouts, 2)
  assert.equal(run.result, 750)
  assert.equal(run.done, true)
}
// Time and heading use the same metre scale as the vehicle, with no
// checkpoints, scoring or record writes during a warp, roll or pause.
const spots = [
  { x: 0, z: 60 },
  { x: 80, z: 60 },
  { x: 80, z: 0 },
]
const point = (x, z) => ({ x, z })
// The display includes previous precision cuts and manual resets even
// during a tow, without awarding the next flag from a motionless car.
{
  const held = new TrailHunt('liwa', spots, local)
  held.tow(1, wait, t)
  assert.equal(held.result, 0)
  held.update(5, drive, t, spots[0], 0)
  held.update(0.25, drive, t, spots[0], 0)
  assert.equal(held.bonus, 2)
  held.tow(2.5, wait, t)
  assert.equal(held.result, 5.75)
  held.resetCar()
  held.tow(2.5, wait, t)
  assert.equal(held.result, 10.25)
  assert.equal(held.resets, 1)
  assert.deepEqual(held.splits, [3.25])
  assert.equal(held.index, 1)
}
const h = new TrailHunt('liwa', spots, local)
const step = (p, car = t, time = 0.1) => h.update(time, drive, car, p, 0)
h.update(1, wait, t, point(1, 1), 0)
assert.ok(!h.started && h.target === 0)
step(spots[0])
assert.deepEqual(h.restartPoint(), { x: 0, z: 0, yaw: 0 })
assert.equal(h.found, 0)
step(spots[0], { ...t, rolledOver: true })
step(spots[0], { ...t, airborne: true })
assert.equal(h.found, 0)
step(spots[0])
assert.equal(h.precise, 1)
step(spots[0])
assert.equal(h.index, 1)
h.resetCar()
assert.equal(h.restartPoint().z, 60)
assert.equal(h.resets, 1)
step(point(64, 60), t, 30)
step(point(67, 60))
step(point(69, 60))
step(point(67, 60))
assert.equal(h.index, 2)
assert.equal(h.precise, 1)
step(point(80, 2), t, 30)
step(point(80, 1))
assert.ok(h.done && h.record && h.medal === 2)
assert.ok(h.result > huntLimits.liwa[2] && h.result <= huntLimits.liwa[1])
assert.equal(h.found, 7)
assert.equal(h.precise, 2)
assert.equal(h.splits.length, 3)
assert.equal(h.result, Math.max(0, h.elapsed + 2 - 4))
local.setItem(bestKey('bash', 'liwa'), 'NaN')
assert.equal(bestResult('bash', 'liwa', local), null)
storage.clear()
for (let trial = 0; trial < 2; trial++) {
  const run = new TrailHunt('liwa', spots, local)
  for (const i of [2, 0, 1]) {
    const target = spots[i]
    for (let s = 0; s < (trial ? 25 : 20) * 30; s++) {
      const p =
        s < (trial ? 25 : 20) * 30 - 4
          ? point(target.x + 21, target.z)
          : point(target.x, target.z)
      run.update(1 / 30, drive, t, p, 0)
    }
  }
  assert.ok(run.done && run.saved)
  assert.equal(run.medal, trial ? 2 : 3)
  assert.equal(run.record, trial === 0)
  if (trial)
    assert.ok(
      run.reference.length === 3 &&
        run.reference[2] === run.previous &&
        run.previous < run.result,
    )
}
console.log('Style Rush scoring, timing and Trail Hunt navigation passed')

// Survey hardware follows coarse, then driving triangles. An unrelated
// upload must not update instances or resurvey a distant desert.
{
  const T = await import('three/webgpu')
  const { trailArt } = await import('../src/trail-art.js')
  const spots = survey('liwa', () => 0)
  let probes = 0,
    level
  const distant = {
    version: 0,
    height() {
      return level
    },
  }
  const terrain = {
    revision: 1,
    surface: { time: 1 },
    chunks: new Map(),
    distant,
  }
  const g = {
    terrain,
    chase: { reducedMotion: true },
    rig: { scene: new T.Scene() },
    groundAt() {
      probes++
      return 19
    },
  }
  const art = trailArt(g, spots)
  const run = { found: 0, has: (i) => !!(run.found & (1 << i)) }
  const tick = () => art.update(run, 1 / 30)
  tick()
  const [posts, flags] = art.group.children
  const p = flags.geometry.attributes.position
  assert.equal(posts.count, 96)
  assert.equal(probes, 30)
  assert.equal(p.count, 384)
  assert.equal(flags.geometry.drawRange.count, 576)
  const id = posts.instanceMatrix.version
  const height = () => posts.instanceMatrix.array[13]
  for (let i = 0; i < 48; i++) {
    terrain.revision++
    tick()
  }
  assert.equal(posts.instanceMatrix.version, id)
  assert.equal(probes, 30)
  level = 3
  distant.version++
  tick()
  assert.ok(Math.abs(height() - 6.45) < 1e-4)
  const { x, z } = spots[0]
  const key = Math.floor(x / 128) + ',' + Math.floor(z / 128)
  const geometry = {
    userData: { resolution: 1 },
    attributes: { position: { array: new Float32Array(12).fill(8) } },
  }
  terrain.chunks.set(key, { revision: ++terrain.revision, mesh: { geometry } })
  tick()
  assert.ok(Math.abs(height() - 11.45) < 1e-4)
  run.found = 1
  tick()
  assert.equal(posts.count, 80)
  assert.equal(flags.geometry.drawRange.count, 480)
  assert.equal(p.getX(0), spots[1].x)
  g.chase.reducedMotion = false
  const version = p.version
  art.update(run, 1 / 12, 2)
  assert.ok(p.version > version)
  assert.ok(flags.geometry.attributes.normal.array.every(Number.isFinite))
  for (let i = 4; i < 64; i += 4)
    for (let j = 0; j < 6; j++)
      assert.equal(p.array[i * 3 + j], p.array[(i - 2) * 3 + j])
  run.done = true
  tick()
  assert.equal(art.group.visible, false)
  console.log(
    'All six Trail Hunt flags follow streamed ground and share fabric edges.',
  )
}
