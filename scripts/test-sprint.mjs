import assert from 'node:assert/strict'
import { routes, Sprint, timeText, bestOf } from '../src/sprint.js'
assert.equal(timeText(59.999), '1:00.00')
assert.equal(timeText(99.207), '1:39.21')
const data = new Map()
const storage = {
  getItem: (key) => data.get(key),
  setItem: (key, value) => data.set(key, value),
}
const broken = {
  getItem() {
    throw Error('disabled')
  },
  setItem() {
    throw Error('disabled')
  },
}
function race(run, velocity) {
  const { course } = run
  for (const q of course.gates) {
    let distance = 0
    while (distance < q.d) {
      distance = Math.min(distance + velocity / 120, q.d)
      const event = run.advance(
        q.px + distance * q.dx,
        q.pz + distance * q.dz,
        1 / 120,
        1,
        velocity * 3.6,
      )
      if (event) {
        assert.equal(event, q === course.gates.at(-1) ? 'finish' : 'gate')
      }
    }
  }
  assert.ok(run.done && run.index === 10)
  assert.ok(run.clock > 0 && Math.abs(run.clock - course.length / velocity) < 1)
}
for (const course of Object.values(routes)) {
  assert.equal(course.gates.length, 10)
  assert.ok(course.length >= 860 && course.length <= 1200)
  assert.ok(course.gates.every((g) => g.d > 45 && g.d < 161 && g.r >= 15))
  assert.ok(
    course.medals[0] > course.medals[1] && course.medals[1] > course.medals[2],
  )
  const run = new Sprint(course, storage)
  for (let i = 0; i < 250; i++) run.advance(course.x, course.z, 0.01, 0, 0)
  assert.equal(run.clock, 0)
  assert.equal(run.recover().x, course.x)
  assert.equal(run.recoveries, 0)
  race(run, 23)
  assert.equal(run.record, true)
  const first = run.clock
  run.advance(7, 8, 0.01, 1, 90)
  assert.equal(run.clock, first)
  assert.equal(bestOf(course, storage).time, first)
  run.reset()
  race(run, 32)
  assert.equal(run.record, true)
  assert.equal(run.medal, 3)
  assert.ok(run.delta < 0)
  const gold = run.best.time
  run.reset()
  race(run, 14)
  assert.equal(run.record, false)
  assert.equal(bestOf(course, storage).time, gold)
  const ro = new Sprint(course, broken)
  race(ro, 24)
  assert.ok(ro.best.time > 0 && ro.clock === ro.best.time)
  run.reset()
  const q = run.target
  // Cross just outside the flag, come back and pass it. An instantaneous
  // warp over multiple gates must never count as completing a route.
  for (let i = -70; i < 26; i++)
    run.advance(
      q.x + q.dx * i + q.dz * (q.r + 4),
      q.z + q.dz * i - q.dx * (q.r + 4),
      0.03,
      1,
      108,
    )
  assert.equal(run.index, 0)
  assert.equal(run.missed, true)
  assert.equal(
    run.advance(q.x + q.dx * 134, q.z + q.dz * 134, 0.03, 1, 108),
    'recover',
  )
  const t = run.clock
  const p = run.recover()
  assert.equal(run.clock, t + 2)
  assert.equal(run.recoveries, 1)
  assert.equal(run.missed, false)
  assert.equal(p.x, course.x)
  run.advance(q.x, q.z, 0.01, 1, 60)
  assert.equal(run.index, 0)
}
assert.equal(data.size, 4)
console.log(
  'Gate sprint · four routes, timing, misses, recovery, local splits and medals',
)
import { Vector3 } from 'three/webgpu'
import { rejoin } from '../src/landing.js'
for (const course of Object.values(routes)) {
  const run = new Sprint(course)
  for (let i = 0; i < course.gates.length; i++) {
    run.index = i
    const p = rejoin(run, (x, z) => x * 0.21 - z * 0.49 + 29)
    const up = new Vector3(0, 1, 0).applyQuaternion(p.rotation)
    const normal = new Vector3(-0.21, 1, 0.49).normalize()
    assert.ok(up.dot(normal) > 0.99999)
    const f = new Vector3(0, 0, 1).applyQuaternion(p.rotation)
    assert.ok(Math.abs(Math.atan2(f.x, f.z) - p.yaw) < 1e-6)
    assert.ok(Math.hypot(p.x - run.target.px, p.z - run.target.pz) < 1e-6)
    assert.ok(p.height > p.x * 0.21 - p.z * 0.49 + 30)
  }
}
import { inCorridor } from '../src/sprint.js'
for (const [name, c] of Object.entries(routes))
  for (const gate of c.gates) {
    assert.equal(inCorridor(name, gate.x, gate.z, 8), true)
    assert.equal(
      inCorridor(
        name,
        gate.px + gate.dx * gate.d * 0.5,
        gate.pz + gate.dz * gate.d * 0.5,
      ),
      true,
    )
  }
assert.ok(inCorridor('liwa', 2, 217, 5))
assert.equal(inCorridor('liwa', 530, 729, 42), false)

import { survey, onLeg } from '../src/route-chart.js'
for (const c of Object.values(routes)) {
  const chart = survey(c, (x, z) => 32 * Math.sin(0.001 * x * z))
  assert.equal(chart.heights.at(-1).d, c.length)
  assert.ok(chart.heights.length > 165)
  assert.ok(!/NaN|Infinity/.test(chart.hill))
  for (const p of c.gates) {
    assert.ok(Math.abs(onLeg(p, p.x, p.z) - p.length) < 1e-6)
    assert.ok(
      Math.abs(onLeg(p, p.px - p.dx * 30, p.pz - p.dz * 30) - p.length + p.d) <
        1e-6,
    )
    assert.ok(chart.mapX(p.x) >= 10 - 1e-5 && chart.mapX(p.x) <= 94.001)
    assert.ok(chart.mapZ(p.z) >= 8 - 1e-5 && chart.mapZ(p.z) <= 92.001)
  }
}
console.log(
  'Verified ten gates, 5 m elevation profiles and active-leg limits in each desert.',
)
