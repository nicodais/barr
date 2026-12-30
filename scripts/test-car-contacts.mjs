import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Vector3, Quaternion } from 'three/webgpu'
import { carContacts, trafficStep } from '../src/car-contacts.js'
import { carSample } from '../src/medal-lines.js'
import { lab } from './vehicle-lab.mjs'
import { instrument } from './lab-bed.mjs'

// Sample the shipped convoy paths on a flat pad to check horizontal
// clearance for every spawn. An idle driver must be safe for the full loop.
{
  const source = readFileSync('dist/game.js', 'utf8')
  const start = source.indexOf('function hh(')
  const end = source.indexOf('function fG(', start)
  assert.ok(start > 0 && end > start && end - start < 1000)
  const pose = Function('KA', source.slice(start, end) + 'return hh')(() => 0)
  const spawns = source.match(/ae=(\{sunbowl:.*?\}\})\}\);function Yh\(/)
  assert.ok(spawns && spawns[1].length < 1000)
  const pads = Object.values(Function('return ' + spawns[1])()).filter(
    (p) => Math.hypot(p.x, p.z) > 30,
  )
  assert.equal(pads.length, 4)
  pads.push({ x: 0, z: 0 })
  const point = {}
  for (const key of ['wh', 'Dh']) {
    const a = source.indexOf(key + '=[{cx:') + 3
    const b = source.indexOf(']', a) + 1
    assert.ok(a > 3 && b > a && b - a < 500)
    const routes = Function('return ' + source.slice(a, b))()
    for (const route of routes)
      for (let k = 0; k < 4096; k++) {
        pose(route, (k * Math.PI) / 2048, point)
        for (const p of pads)
          assert.ok(Math.hypot(point.x - p.x, point.z - p.z) > 20)
      }
  }
}

const make = await lab()
const dt = 1 / 60
const line = (x, y, z, v) => ({
  duration: 12,
  sample(t, p) {
    p.position.set(x, y, z + t * v)
    p.rotation.identity()
    return p
  },
})
function grid(i, height, velocity) {
  const p = make({ type: 'wagon', soft: 0.2, attach: instrument })
  const { car, world, sim } = p
  const lines = [0, 1, 2].map((k) =>
    line(k === i ? 0 : 200, height, 0, velocity),
  )
  const run = { clock: 0, started: true }
  const g = {
    vehicle: car,
    world,
    scenerySim: sim,
    sprint: { run, pack: { lines } },
    input: { vehicle: { throttle: 0.25, brake: 0 } },
    extreme: { destroyed: false },
    get curPos() {
      return car.position
    },
  }
  car.body.enableCcd(true)
  const contacts = carContacts(g)
  const stepper = p.bed.advance
  p.bed.advance = (time, ctrl) => {
    contacts.before(time)
    stepper(time, ctrl)
  }
  function tick() {
    p.step()
    contacts.after()
    run.clock += dt
  }
  return { ...p, g, contacts, tick, run }
}
for (let i = 0; i < 3; i++) {
  for (const kind of ['rear', 'side', 'over', 'pass', 'head']) {
    const speed = kind === 'head' ? -16 : kind === 'rear' ? 10 : 0
    const { car, contacts, run, tick, world, destroy } = grid(
      i,
      kind === 'over' ? 6 : 1.05,
      speed,
    )
    const initial = world.colliders.len()
    const cross = kind === 'side'
    car.warpTo(
      cross ? -13 : kind === 'pass' ? 3.15 : 0,
      cross ? 0 : -17,
      cross ? Math.PI / 2 : 0,
      1.09,
    )
    car.body.setLinvel({ x: cross ? 27 : 0, y: 0, z: cross ? 0 : 47 }, true)
    let gap = 100,
      recoil = 0
    const q = carSample()
    for (let k = 0; k < 46; k++) {
      tick()
      const z = run.clock * speed
      q.position.set(0, 0, z)
      contacts.render(i, run.clock, q)
      gap = Math.min(
        gap,
        cross ? q.position.x - car.position.x : q.position.z - car.position.z,
      )
      recoil = Math.max(recoil, cross ? q.position.x : q.position.z - z)
      assert.equal(world.colliders.len(), initial + 1)
    }
    const info = { i, kind, gap, recoil, ...contacts.stats }
    if (kind === 'over' || kind === 'pass') {
      assert.equal(contacts.stats.hits, 0, JSON.stringify(info))
      assert.ok(gap < 0, JSON.stringify(info))
    } else {
      assert.ok(
        contacts.stats.hits >= 1 && contacts.stats.peak > 5,
        JSON.stringify(info),
      )
      assert.ok(gap > (cross ? 1.65 : 3.3), JSON.stringify(info))
      assert.ok(recoil > 0.04 && recoil <= 0.89, JSON.stringify(info))
    }
    if (i === 0)
      console.log(
        kind,
        'min separation',
        gap.toFixed(2),
        'm, recoil',
        recoil.toFixed(2),
        'm',
      )
    run.clock += 2
    tick()
    assert.ok(Math.abs(car.body.linvel().z) < 90)
    contacts.clear()
    assert.equal(world.colliders.len(), initial)
    destroy()
  }
}
// A restart inside an opponent must never produce a launch impulse.
{
  const { car, run, tick, contacts, destroy } = grid(0, 1.05, 12)
  car.warpTo(0, 0, 0, 1.05)
  tick()
  assert.equal(contacts.stats.active, 0)
  assert.equal(contacts.stats.hits, 0)
  for (let k = 0; k < 34; k++) tick()
  assert.equal(contacts.stats.active, 1)
  assert.equal(contacts.stats.hits, 0)
  assert.ok(Math.abs(car.body.linvel().z) < 0.5)
  run.done = true
  tick()
  assert.equal(contacts.stats.active, 0)
  destroy()
}
// A single 20 Hz render frame with three physics steps should move the
// convoy exactly as far as three 60 Hz frames without any velocity spike.
for (const count of [1, 2, 3, 5]) {
  const { world, sim, destroy } = make({ attach: instrument })
  const body = world.createRigidBody(
    sim.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 1, 0),
  )
  const rotation = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.05)
  const proxy = {
    body,
    actor: { kind: 'vehicle', x: 0, y: 1, z: dt * count * 12, rotation },
  }
  for (let i = count; i > 0; i--) {
    trafficStep([proxy], i)
    world.step()
    assert.ok(Math.abs(body.linvel().z - 12) < 0.001)
  }
  assert.ok(Math.abs(body.rotation().x - rotation.x) < 1e-5)
  destroy()
}
console.log(
  'Vehicle contact · 3 rivals, 5 approaches, recovery, disposal, convoy movement and bank angles passed',
)
