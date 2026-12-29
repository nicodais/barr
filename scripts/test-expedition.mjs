import assert from 'node:assert/strict'
import { events, expeditionCourse, ExpeditionRun } from '../src/expedition.js'
import {
  garage,
  buy,
  career,
  restore,
  record,
  weekAt,
  level,
  tune,
} from '../src/club.js'
import { hollow, yieldDepth, crown, scrapeChassis } from '../src/dig.js'
import { storyCut } from '../src/story.js'
const t = { speed: 32, wheelsOnGround: 4, airtime: 0, slipAngle: 0 },
  input = { throttle: 0.64, brake: 0, handbrake: 0 }
for (const { id } of events)
  for (const pro of [false, true]) {
    const c = expeditionCourse(id, pro)
    const run = new ExpeditionRun(c)
    for (let s = 0; s < c.length + 2 && !run.done; s++) {
      const p = c.point(s)
      assert.ok(
        Math.abs(c.forward(p.x, p.z) - s) < 1e-6 &&
          Math.abs(c.side(p.x, p.z)) < 1e-6,
      )
      assert.ok([p.x, p.z].every((v) => Math.abs(v) < 1024))
      assert.ok(Number.isFinite(c.height(p.x, p.z, () => 0)))
      assert.ok(c.surface(p.x, p.z).softness <= 1)
      const warp = run.update(p.x, p.z, t, input, 1 / 32)
      assert.equal(warp, undefined)
    }
    assert.ok(run.done && !run.fail && run.index === c.gates.length)
    assert.equal(run.penalty, 0)
    if (!pro) record(run, 'wagon')
    run.reset()
    const p = c.point(0, 3 * c.width)
    const warp = run.update(p.x, p.z, t, input, 1 / 60)
    assert.ok(warp && Math.abs(c.side(warp.x, warp.z)) < 1e-6)
    assert.equal(run.penalty, 3)
    run.reset()
    if (id === 'storm' || id === 'quarter') {
      for (let n = 0; n < 8000 && !run.done; n++)
        run.update(c.start.x, c.start.z, t, input, 1 / 60)
      assert.equal(run.fail, id === 'storm' ? 'storm' : 'fuel')
      assert.equal(run.medal, 0)
    }
  }
assert.ok(level() >= 2)
assert.equal(
  weekAt(Date.parse('2026-12-27T20:00:00Z')) -
    weekAt(Date.parse('2026-12-27T19:59:59Z')),
  1,
)
assert.ok(buy('pickup', 'owned') && buy('pickup', 'engine'))
assert.ok(!buy('pickup', 'owned') && !buy('pickup', 'unlisted'))
assert.equal(garage('pickup').engine, 1)
const backup = JSON.parse(JSON.stringify(career))
assert.equal(restore(backup).vehicles.pickup.engine, 1)
assert.equal(
  restore({ vehicles: { wagon: { plate: '<42>', tyres: 29 } } }).vehicles.wagon
    .plate,
  '',
)
const before = globalThis.window
globalThis.window = { Desert: {} }
const g = {
  vehicle: { tuning: { engineForce: 100 } },
  settings: { vehicle: { body: 'pickup' } },
}
tune(g)
assert.ok(Math.abs(g.vehicle.tuning.engineForce - 106.75) < 1e-6)
window.Desert.expedition = { weekly: true }
g.vehicle.tuning.engineForce = 100
tune(g)
assert.equal(g.vehicle.tuning.engineForce, 100)
if (before === undefined) delete globalThis.window
else globalThis.window = before
const field = hollow(6, 9)
assert.ok(
  field > 0.75 && yieldDepth(field, 3, 0.3, 0) < yieldDepth(field, 3, 1, 0),
)
assert.ok(yieldDepth(field, 3, 1, 0) > yieldDepth(field, 27, 1, 0))
assert.ok(yieldDepth(field, 3, 1, 0) > yieldDepth(field, 3, 1, 0.8))
const bed = { cx: 0, cz: 0, patchY: new Float32Array(625).fill(1) }
const J = { x: 0, y: 0, z: 0 },
  soil = { work: 0, heave: 0.05, belly: 0 }
assert.equal(crown(bed, 1, 3), 1)
assert.equal(crown(bed, 25, 0), -Infinity)
scrapeChassis(
  { position: { x: 0, y: 1.72, z: 0 }, tuning: { mass: 2100 } },
  bed,
  soil,
  { x: 5, y: -8, z: 17 },
  { x: 0, y: 1, z: 0 },
  J,
  1 / 60,
)
assert.ok(soil.work > 0 && soil.belly > 0 && J.x < 0 && J.z < 0 && J.y === 0)
const cut = storyCut(
  {
    count: 12,
    frame: (i) => ({
      time: i * 0.5,
      telemetry: { speedKph: 40 },
      cup: { splash: i === 9 ? 1 : 0 },
    }),
    from: 0,
    to: 5.5,
  },
  { score: 315, code: 'L-315', caption: 'Test\nMore' },
)
assert.deepEqual(
  [cut.from, cut.to, cut.story.caption, cut.story.code],
  [0, 5.5, 'Test', 'L-315'],
)
console.log(
  'Tested 10 expedition variants, recovery, fuel, storm, workshop, stock rules, sand flotation and selection of Karak highlights.',
)
