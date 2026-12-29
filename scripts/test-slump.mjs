import assert from 'node:assert/strict'
import { bedPhysics } from '../src/transport.js'
import { grade } from '../src/slump.js'

function slope(gx, gz = 0, channel = false) {
  const bed = {
    time: 0,
    cx: 0,
    cz: 0,
    uniforms: { uContactSize: { value: 193 } },
    marks: new Map(),
    changed: new Set(),
    clear() {
      this.marks.clear()
      this.changed.clear()
    },
    patchY: Float32Array.from({ length: 625 }, (_, k) => {
      const x = (((k / 25) | 0) - 12) * 2,
        z = ((k % 25) - 12) * 2
      return -gx * (channel ? Math.min(2, x) : x) - gz * z
    }),
  }
  const advance = bedPhysics(bed)
  const tick = (n = 1) => {
    for (let i = 0; i < n; i++) {
      bed.time += 1 / 60
      advance(1 / 60)
    }
  }
  return { bed, tick, flow: bed.avalanche }
}
const f = {
  ux: 0,
  uz: 1,
  x: 0,
  z: 0,
  travel: 0.55,
  depth: 0.105,
  half: 0.186,
  soft: 0.83,
  slide: 0.82,
  slip: 0.71,
  bank: 0.92,
  slope: 0,
}
function run(s, turn = 1, level = false, soft = 0.83) {
  const { bed, tick, flow } = slope(s * turn, 0, level)
  let peak = 0,
    reach = 0,
    prev = -2e5
  const path = { ...f, slide: f.slide * turn, slope: s * turn, soft }
  for (let i = 0; i < 30; i++) {
    tick(2)
    path.z = i * 0.55 - 7.8
    bed.stamp(path)
  }
  for (let i = 0; i < 180; i++) {
    tick()
    peak = Math.max(peak, flow.count)
    assert.ok(flow.count <= flow.pool.length)
    for (let j = 0; j < flow.count; j++) {
      const p = flow.pool[j]
      assert.ok(p.vx * turn >= 0 && Math.abs(p.vz) < 0.00001)
      assert.ok(Number.isFinite(p.x + p.z + p.length + p.age))
      reach = Math.max(reach, p.x * turn)
    }
    const { released, moving, dropped, retired } = flow.totals
    assert.ok(released >= prev)
    prev = released
    assert.ok(Math.abs(released - moving - dropped - retired) < 1e-6)
  }
  assert.equal(flow.count, 0)
  assert.ok(Math.abs(flow.totals.moving) < 1e-6)
  const { launched, released, dropped } = flow.totals
  bed.clear()
  assert.equal(flow.totals.released, 0)
  assert.equal(bed.marks.size, 0)
  return { peak, reach, launched, released, dropped }
}
for (let v of [0, 0.16, 0.23]) assert.equal(run(v).launched, 0)
assert.equal(run(0.83, 1, false, 0.11).launched, 0)
const steep = run(0.78),
  mirror = run(0.78, -1)
const medium = run(0.5),
  bowl = run(0.78, 1, true)
assert.ok(steep.launched > 0 && steep.dropped > 0)
assert.ok(medium.reach < steep.reach && medium.released <= steep.released)
assert.ok(bowl.reach < steep.reach)
assert.deepEqual(mirror, steep)

{
  const { flow, bed, tick } = slope(0.82, 0.73)
  const check = {}
  assert.ok(grade(bed, 2, 2.66, check))
  assert.ok(Math.abs(check.gx - 0.82) + Math.abs(check.gz - 0.73) < 1e-5)
  assert.equal(grade(bed, -24, 3, check), false)
  const event = { i: 0, j: 0, peak: 0.075, target: 0.032 }
  assert.equal(flow.start(event), true)
  tick(22)
  assert.ok(flow.pool[0].z > 0 && flow.pool[0].x > flow.pool[0].z)
  bed.cx += 52
  tick(4)
  assert.equal(flow.count, 0)
  assert.equal(flow.totals.dropped, 0)
  assert.equal(flow.totals.released, flow.totals.retired)
}
{
  const { bed, tick, flow } = slope(0.69)
  const t0 = process.cpuUsage()
  let high = 0
  for (let i = 0; i < 260; i++) {
    for (let j = 0; j < 30; j++)
      flow.start({
        i: j - 15,
        j: (i % 13) * 3 - 20,
        peak: 0.075,
        target: 0.035,
      })
    tick(2)
    assert.ok(flow.count <= 148)
    high = Math.max(high, flow.count)
  }
  assert.ok(high >= 140)
  const dt = process.cpuUsage(t0)
  tick(155)
  assert.equal(flow.count, 0)
  for (const { depth } of bed.marks.values()) assert.ok(depth <= 0.058)
  console.log(
    'Slump stress',
    high,
    'active, CPU ms/step',
    ((dt.system + dt.user) / 260000).toFixed(3),
  )
}
console.log('Physical fall, static friction, taper, budget and mass balance', {
  steep,
  medium,
  bowl,
})
