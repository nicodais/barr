import { routes } from '../src/sprint.js'
import {
  carSample,
  medalLines,
  racePlace,
  rawTime,
} from '../src/medal-lines.js'
import { gridTyre, readGrid } from '../src/rival-cars.js'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
function read(file) {
  const raw = readFileSync('assets/field/' + file + '.mesh')
  return raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)
}
const cars = readGrid(read('grid'))
for (const g of [gridTyre(), ...cars.map((a) => a.geo)]) {
  assert.ok(g.index.count > 0 && g.index.count < 40000)
  for (const a of Object.values(g.attributes))
    assert.ok(a.array.every(Number.isFinite))
  assert.ok(
    g.index.array.every((v) => v >= 0 && v < g.attributes.position.count),
  )
}
const tyre = gridTyre()
let count = 0
for (let i = 0; i < tyre.attributes.position.count; i++) {
  const p = tyre.attributes.position,
    n = tyre.attributes.normal
  if (Math.hypot(p.getY(i), p.getZ(i)) > 0.4) {
    count++
    assert.ok(p.getY(i) * n.getY(i) + p.getZ(i) * n.getZ(i) > 0.21)
  }
}
assert.ok(count > 20)
assert.equal(cars.length, 3)
export function checkCourse(course) {
  const crew = medalLines(read('race-' + course.id), course)
  let time = 0,
    overlap = 0,
    closest = Infinity,
    wait = 0,
    count = 0
  const samples = crew.map(() => carSample()),
    last = crew.map(() => carSample())
  for (let k = 0; k < crew.length; k++) {
    const run = crew[k],
      sample = samples[k]
    assert.equal(run.duration, course.medals[k])
    assert.equal(run.gates.at(-1), run.duration)
    let prev = 0
    for (let i = 0; i < run.gates.length; i++) {
      const t = run.gates[i],
        q = course.gates[i]
      assert.ok(t > prev)
      prev = t
      run.sample(t, sample)
      assert.equal(sample.gate, i + 1)
      const dx = sample.position.x - q.x,
        dz = sample.position.z - q.z
      assert.ok(Math.abs(dx * q.dx + dz * q.dz) < 4.15, 'outside gate depth')
      assert.ok(
        Math.abs(dx * q.dz - dz * q.dx) < q.r + 1.7,
        'outside gate width',
      )
    }
    run.sample(0, last[k])
    assert.ok(run.sample(-2, sample).position.equals(last[k].position))
    assert.equal(rawTime(0, run.duration, run.recorded), 0)
  }
  for (let i = 0; i <= course.medals[0] * 60; i++) {
    time = i / 60
    for (let k = 0; k < crew.length; k++) {
      const run = crew[k],
        p = run.sample(time, samples[k]),
        prev = last[k]
      count++
      const d = p.position.distanceTo(prev.position)
      assert.ok(d < 1.67, 'jump in recording')
      assert.ok(Math.abs(p.rotation.length() - 1) < 1e-5)
      assert.ok(p.heights.every((v) => v >= -1 && v <= 0.05))
      assert.ok(p.travel >= prev.travel - 0.001)
      run.sample(time, prev)
      if (time > 4 && time < run.duration && p.speed < 1.1) wait++
      for (let j = 0; j < k; j++) {
        if (time >= run.duration) continue
        const distance = p.position.distanceTo(samples[j].position)
        closest = Math.min(closest, distance)
        if (distance < 2.62) overlap++
      }
    }
  }
  for (let medal = 0; medal < 4; medal++)
    assert.equal(racePlace({ done: true, medal }, null, samples), 4 - medal)
  console.log(
    'Race',
    course.id,
    count,
    'samples, closest gap',
    closest.toFixed(2),
    'm, tight',
    overlap,
    'stalled',
    wait,
  )
}
const arg = process.argv[1]?.endsWith('test-medal-lines.mjs')
  ? process.argv.slice(2)
  : []
for (const id of arg.length ? arg : Object.keys(routes)) checkCourse(routes[id])
