import assert from 'node:assert/strict'
import {
  orient,
  project,
  chart,
  courseFor,
  targetFor,
  relief,
  minimap,
  mapRange,
} from '../src/minimap.js'
import { wadi, gates } from '../src/wadi.js'
import { events, expeditionCourse, ExpeditionRun } from '../src/expedition.js'
import { routes, Sprint } from '../src/sprint.js'

const p = { x: -635, z: 411 }
for (const route of [
  null,
  ...[105, 154, 165, 192].map((radius) => ({ radius })),
]) {
  const initial = mapRange(route, 0)
  assert.equal(initial, (route?.radius || 275) * 1.16)
  assert(mapRange(route, 30) > initial)
  assert.equal(mapRange(route, -52), mapRange(route, 45))
  assert((mapRange(route, 45) * 96) / 92 + 64 < 512)
}
const f = { x: 0, z: 1 },
  q = {}
for (let i = 0; i < 360; i++) {
  const yaw = (i * Math.PI) / 180
  const x = Math.sin(yaw),
    z = Math.cos(yaw)
  orient({ x: 0.61 * x, z: 0.61 * z }, f)
  project({ x: p.x + x * 25, z: p.z + z * 25 }, p, f, 2, q)
  assert.ok(Math.abs(q.x) < 1e-8 && Math.abs(q.y + 50) < 1e-8)
  project({ x: p.x - z * 25, z: p.z + x * 25 }, p, f, 2, q)
  assert.ok(Math.abs(q.y) < 1e-8 && Math.abs(q.x - 50) < 1e-8)
  const before = { ...f }
  orient({ x: 0, z: 0 }, f)
  assert.deepEqual(f, before)
}
for (const course of Object.values(routes)) {
  const run = new Sprint(course)
  const g = { sprint: { run } }
  const route = chart(courseFor(g))
  assert.deepEqual(route.path[0], { x: course.x, z: course.z })
  for (let i = 0; i < course.gates.length; i++) {
    run.index = i
    assert.equal(targetFor(g, route), course.gates[i])
  }
  run.reset()
  assert.equal(targetFor(g, route), course.gates[0])
}
for (const event of events) {
  const course = expeditionCourse(event.id),
    run = new ExpeditionRun(course)
  const g = { expedition: { run } }
  const route = chart(courseFor(g))
  assert.deepEqual(route.path.at(-1), course.point(course.length))
  for (let i = 0; i < course.gates.length; i++) {
    run.index = i
    assert.equal(targetFor(g, route), course.gates[i])
  }
}
{
  const g = { karak: { route: { next: 0 } } }
  const route = chart(courseFor(g))
  for (let i = 0; i < gates.length * 3; i++) {
    g.karak.route.next = i
    assert.deepEqual(targetFor(g, route), wadi.point(gates[i % gates.length].s))
  }
  const lap = {
    course: { length: 800, gates: 8, at: (s) => ({ x: s % 800, z: 1 }) },
    lap: 0,
    gate: 0,
  }
  const derby = { lap },
    loop = chart(courseFor(derby))
  assert.equal(targetFor(derby, loop).x, 0)
  lap.lap = 1
  assert.equal(targetFor(derby, loop).x, 100)
  lap.gate = 7
  assert.equal(targetFor(derby, loop).x, 0)
}
const pois = [
  { x: 0, z: 0, id: 'ghaf' },
  { x: -600, z: 418, id: 'teastand' },
]
const g = { progress: { discovered: new Set() } }
assert.equal(targetFor(g, null, pois, p), pois[1])
g.progress.discovered.add('teastand')
assert.equal(targetFor(g, null, pois, p), pois[0])
g.progress.discovered.add('ghaf')
assert.equal(targetFor(g, null, pois, p), null)
g.challenge = { run: { spots: pois, target: 0 } }
assert.equal(targetFor(g, null, pois, p), pois[0])
g.challenge.run.target = 1
assert.equal(targetFor(g, null, pois, p), pois[1])
const h = new Float32Array(256 * 256).fill(-9999)
const rgba = new Uint8ClampedArray(128 * 128 * 4)
relief(h, 256, rgba)
assert.deepEqual([...rgba.slice(0, 4)], [38, 48, 51, 255])
assert.ok(rgba.every((v, i) => v === rgba[i % 4]))
h[0] = 140
relief(h, 256, rgba)
assert.ok(rgba[0] > 38 && rgba[4] === 38)
console.log(
  'Minimap · heading and right turns, all routes, loop wraps, discoveries, targets and missing tiles',
)

{
  const h = Float32Array.from(
    { length: 256 * 256 },
    (_, i) => Math.sin(i * 0.013) * 70,
  )
  const full = new Uint8ClampedArray(128 * 128 * 4),
    stripes = full.slice()
  relief(h, 256, full)
  for (let i = 0; i < 128; i += 32) relief(h, 256, stripes, i, i + 32)
  assert.deepEqual(stripes, full)
}

// A normal crossing can shade the next map over four ticks, but each
// draw must still use the origin of the image that has been published.
{
  const renderPos = { x: 0, z: 0 }
  const draws = []
  let images = 0
  const ctx = new Proxy(
    {
      createImageData: () => ({ data: rgba }),
      putImageData: () => images++,
      drawImage(tile, x, z, w) {
        draws.push([images, Math.round(renderPos.x + (x * 1024) / w)])
      },
    },
    { get: (ctx, k) => ctx[k] ?? (() => {}) },
  )
  globalThis.document = {
    createElement: () => ({ getContext: () => ctx, setAttribute() {} }),
    getElementById: () => ({ append() {} }),
  }
  globalThis.Path2D = class {}
  const car = {
    choosing: true,
    photo: {},
    renderPos,
    settings: { region: 'liwa' },
    forward: { x: 0, z: 1 },
    extremeCollisions: { proxies: new Map() },
    vehicle: { telemetry: { speed: 36 } },
  }
  const map = minimap(car, true, (en) => en)
  const bind = (x) => map.bind(h, 256, 4, { x: x - 514, y: -514 })
  bind(0)
  map.update(0, [], true)
  car.choosing = false
  renderPos.x = 65
  bind(128)
  for (let i = 0; i < 4; i++) {
    renderPos.x++
    map.update(0.08, [])
  }
  renderPos.x = 1408
  bind(1408)
  map.update(0.01, [])
  assert.deepEqual(draws, [
    [1, -512],
    [1, -512],
    [1, -512],
    [1, -512],
    [2, -384],
    [3, 896],
  ])
  delete globalThis.document
  delete globalThis.Path2D
}
