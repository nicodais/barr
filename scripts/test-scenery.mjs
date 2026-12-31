import { BufferAttribute, BufferGeometry, Matrix4 } from 'three/webgpu'
import { routes } from '../src/sprint.js'
import { cafes, deliveryDistrict } from '../src/delivery.js'
import { instrument } from './lab-bed.mjs'
import { lab } from './vehicle-lab.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {
  landmarkContacts,
  solidLandmark,
  sceneryResponse,
  rockActivity,
  rockContact,
  seatStone,
  eventContacts,
  syncTraffic,
} from '../src/scenery-contacts.js'

const source = fs.readFileSync('base/game.js', 'utf8')
const a = source.indexOf('function sC(C,A,I,g,i,B,Q=0)'),
  b = source.indexOf('function Af()', a)
assert.ok(a >= 0 && b > a && b - a < 5000)
const shapes = Function(
  'gG',
  'Xp',
  source.slice(a, b) + 'return $F',
)(
  [{ x: 2, z: 4 }],
  [
    [-44, 19],
    [31, -47],
    [58, 24],
  ],
)
for (const [id, n] of Object.entries({
  watchtower: 2,
  ghaf: 1,
  cameltrack: 0,
  majlis: 0,
  oilwell: 3,
  pylons: 5,
  teastand: 1,
  famousdune: 0,
  falconry: 0,
  coffeehearth: 0,
  tomb: 8,
  oasis: 2,
})) {
  assert.equal(shapes(id).filter((p) => solidLandmark(id, p)).length, n, id)
}
const make = await lab()
function rig(type = 'wagon') {
  const pad = make({ type, soft: 0.15, attach: instrument })
  const { car, sim, world } = pad
  const g = {
    settings: { vehicle: { body: type } },
    world,
    vehicle: car,
    scenerySim: sim,
    landmarkColliders: [],
    get curPos() {
      return car.body.translation()
    },
    get curQuat() {
      return car.body.rotation()
    },
  }
  const response = sceneryResponse(g)
  car.body.enableCcd(true)
  const tick = pad.bed.advance
  pad.bed.advance = (dt, input) => {
    response(dt)
    tick(dt, input)
  }
  return { ...pad, g, response }
}
// A refill circle must face the wide side of the real Rapier counter.
// Use the service direction directly rather than reusing the render yaw.
{
  const p = rig()
  const stops = deliveryDistrict({}).pois.filter((loc) => loc.service.cafe)
  const colliders = landmarkContacts(
    p.sim,
    p.world,
    stops,
    shapes,
    () => 0,
    () => 0,
    [],
  )
  assert.equal(colliders.length, cafes.length)
  for (const [i, shop] of cafes.entries()) {
    const c = colliders[i]
    const d = Math.hypot(shop.dx, shop.dz)
    const sin = -shop.dx / d,
      cos = -shop.dz / d
    const point = (x, z) => ({
      x: stops[i].x + x * cos + z * sin,
      y: 0.63,
      z: stops[i].z - x * sin + z * cos,
    })
    assert(c.containsPoint(point(1.3, 0)))
    assert(c.containsPoint(point(0, 0.76)))
    assert(!c.containsPoint(point(0, 0.8)))
    assert(!c.containsPoint(point(-1.8, 0.7)), 'Rigid crate')
    assert(!c.containsPoint(point(1.8, 0.15)), 'Rigid banner')
    assert(!c.containsPoint(point(0, d - 15)), 'Blocked refill circle')
  }
  p.destroy()
}
// Exercise the actual vehicle and Rapier shapes with the new village,
// courtyard and rock in the same position on the lab heightfield. A
// through lane is useful only if the entire car can get through it.
for (const [id, model, side] of [
  ['almadam', undefined, 11],
  ['watchtower', 'mleiha', 9],
  ['camelrock', undefined, 0],
]) {
  for (const x of side ? [0, side] : [0]) {
    const p = rig()
    const { g, car, advance, step } = p
    g.landmarkColliders = landmarkContacts(
      p.sim,
      p.world,
      [{ id, model, x: 0, z: 0 }],
      shapes,
      () => 0,
      () => 0,
      [],
    )
    assert.equal(
      g.landmarkColliders.length,
      id === 'almadam' ? 3 : id === 'watchtower' ? 12 : 8,
    )
    car.warpTo(x, -22, 0, 1.32)
    advance(90)
    car.body.setLinvel({ x: 0, y: 0, z: 34 }, true)
    let far = -Infinity
    for (let i = 0; i < 102; i++) {
      step()
      far = Math.max(far, car.position.z)
    }
    assert(x === side ? far < -1 : far > 15, JSON.stringify({ id, x, far }))
    p.destroy()
  }
}
const post = shapes('cameltrack')[22]
// Large asymmetric cliff, far from the collider origin. Exercise the
// shipped Rapier query pipeline before another simulated tick can help.
for (const mobile of [false, true]) {
  const p = rig()
  const { g, sim, world } = p
  const activity = rockActivity(g, sim, mobile)
  const vertices = []
  for (const x of [345, 485])
    for (const y of [-2, 4])
      for (const z of [-600, -580]) vertices.push(x, y, z)
  const points = new Float32Array(vertices)
  const rock = activity.add(points)
  const ray = new sim.Ray({ x: 346, y: 6, z: -591 }, { x: 0, y: -1, z: 0 })
  const visible = () =>
    !!rock.collider && world.castRay(ray, 5, true)?.collider === rock.collider
  activity.update(g.curPos)
  assert.equal(!rock.collider, mobile)
  assert.ok(!rock.collider?.isEnabled() && !visible())
  const approach = (x) => activity.update({ x, z: -591 })
  approach(200)
  if (mobile) assert.equal(rock.collider, null)
  approach(201)
  const cliff = rock.collider
  assert.ok(!cliff.isEnabled())
  assert.equal(rock.points, null)
  approach(216)
  assert.ok(cliff.isEnabled(), 'Approach on the outside edge of a long ledge')
  approach(180)
  assert.ok(cliff.isEnabled(), 'Drifting back within the exit margin')
  approach(160)
  assert.ok(!cliff.isEnabled())
  for (let i = 0; i < 5; i++) {
    approach(346)
    assert.ok(visible(), 'Warp beside the cliff')
    activity.update(g.curPos)
    assert.ok(!visible(), 'Return to spawn')
    assert.ok(p.floor.isEnabled() && p.car.collider.isEnabled())
  }
  assert.deepEqual(g.landmarkColliders, [cliff])
  world.removeCollider(cliff, false)
  g.landmarkColliders = []
  approach(346) // Old field still on screen while the region is replaced.
  p.destroy()
}
// Mobile preload is bounded, nearest first. A jump into an unvisited
// field skips the queue, and a region switch cancels queued work.
{
  const p = rig()
  const { g, sim } = p
  const activity = rockActivity(g, sim, true)
  const add = (x) =>
    activity.add(new Float32Array([x, 0, 0, x + 1, 0, 0, x, 1, 0, x, 0, 1]))
  const first = add(169)
  const far = add(211)
  const near = add(196)
  const remote = add(902)
  const waiting = add(1100)
  const move = (x) => activity.update({ x, z: 0 })
  move(0)
  assert.deepEqual(g.landmarkColliders, [first.collider])
  move(18)
  move(19)
  assert.deepEqual(g.landmarkColliders, [first.collider, near.collider])
  assert.equal(far.collider, null)
  assert.equal(near.collider.isEnabled(), false)
  move(901)
  assert.ok(remote.collider.isEnabled())
  assert.equal(waiting.collider, null)
  const old = g.landmarkColliders
  g.landmarkColliders = []
  move(902)
  assert.equal(waiting.collider, null)
  assert.equal(old.length, 3)
  p.destroy()
}
const place = (p, id, x, z) => {
  p.g.landmarkColliders = landmarkContacts(
    p.sim,
    p.world,
    [{ x, z, id }],
    () => [id === 'post' ? { ...post, x: 0, z: 0 } : shapes(id)[0]],
    () => 0,
    () => 0,
    [],
  )
}
function trial(kind, speed, type, glance = false) {
  const p = rig(type)
  const { car, advance, step, g, response } = p
  const install = {
    pylons: ['pylons', 0, 0, 0.72],
    span: ['pylons', 5, 0],
    derrick: ['oilwell', 0, 0, Math.PI - 0.72],
    valve: ['oilwell', 44, -19],
    pipes: ['oilwell', 11.5, -7.4, -0.37],
    shed: ['oilwell', -3.6, 4.1, -0.72],
  }[kind]
  if (install) {
    const [id, x, z] = install
    g.landmarkColliders = landmarkContacts(
      p.sim,
      p.world,
      [{ id, x, z }],
      shapes,
      () => 0,
      () => 0,
      [],
    )
    assert.equal(g.landmarkColliders.length, id === 'pylons' ? 5 : 3)
  }
  if (kind === 'tower') place(p, 'watchtower', 0, 0)
  if (kind === 'post') place(p, 'post', 0, 0)
  if (kind === 'truck')
    eventContacts(g).parked({ x: 0, y: 1.16, z: 0 }, { x: 0, y: 0, z: 0, w: 1 })
  if (kind === 'brush') g.visitCover = (x, z, visit) => visit(bush)
  const bush = {
    type: 'brush',
    width: 1,
    mat: { elements: { 12: 0, 13: 0, 14: 0 } },
  }
  // A direct strike is normal to the wall. At a corner, check that
  // the body stays out of the structure even if it slides along a face.
  const heading = glance ? 0 : (install?.[3] ?? 0)
  const dx = Math.sin(heading),
    dz = Math.cos(heading)
  car.warpTo(-16 * dx, -16 * dz, heading, 1.32)
  advance(90)
  car.body.setLinvel({ x: speed * dx, y: 0, z: speed * dz }, true)
  let furthest = -Infinity,
    hit = 0,
    maxRise = 0
  for (let i = 0; i < Math.ceil((60 * 26) / speed); i++) {
    step()
    maxRise = Math.max(maxRise, car.position.y)
    furthest = Math.max(furthest, car.position.z * dz + car.position.x * dx)
    if (glance) {
      const { x, z } = car.position
      const c = Math.cos(-0.72),
        s = Math.sin(-0.72)
      assert.ok(
        Math.max(Math.abs(c * x - s * z), Math.abs(s * x + c * z)) >= 2.4,
        'Crossed the drilling platform',
      )
    }
    hit = Math.max(hit, response.stats.loss)
  }
  const result = {
    kind,
    furthest,
    hit,
    hits: response.stats.hits,
    speed: car.body.linvel().z * dz + car.body.linvel().x * dx,
    maxRise,
  }
  p.destroy()
  return result
}
for (const type of ['wagon', 'pickup', 'buggy', 'moto']) {
  for (const speed of [18, 51]) {
    const free = trial('empty', speed, type)
    assert.ok(free.furthest > 0, JSON.stringify(free))
    const solid = ['tower', 'truck', 'pylons', 'derrick', 'pipes', 'shed']
    trial('derrick', speed, type, true)
    const span = trial('span', speed, type)
    assert.deepEqual(
      { ...span, kind: 'empty' },
      free,
      'A power span must be clear',
    )
    for (const kind of ['post', 'brush', 'valve', ...solid]) {
      const r = trial(kind, speed, type)
      const message = JSON.stringify({ speed, type, r, free })
      if (solid.includes(kind)) {
        assert.ok(
          r.furthest < -1 && r.speed < free.speed * 0.14 && r.hits === 0,
          message,
        )
      } else {
        assert.ok(
          r.hits === 1 &&
            r.hit >= 0.02 &&
            r.hit < (kind === 'valve' ? 0.05 : 0.04),
          message,
        )
        assert.ok(
          r.furthest > 0 && r.speed < free.speed && r.speed > free.speed * 0.88,
          message,
        )
      }
      if (speed === 51 && type === 'wagon')
        console.log(
          kind,
          'speed after',
          (r.speed * 3.6).toFixed(1),
          'km/h, clear run',
          (free.speed * 3.6).toFixed(1),
          'km/h',
        )
    }
  }
}
// The two long banks are one low obstacle. Following them should cost
// only one tap, even if different masonry joints stream past each tyre.
for (const type of ['moto', 'wagon']) {
  const p = rig(type),
    { g, car, response } = p
  g.landmarkColliders = landmarkContacts(
    p.sim,
    p.world,
    [{ x: 0, z: 0, id: 'oasis' }],
    shapes,
    () => 0,
    () => 0,
    [],
  )
  assert.equal(g.landmarkColliders.length, 2) // fixture has one palm and the sill
  const launch = (x, z, y) => {
    car.warpTo(x, z, 0, y)
    car.body.setLinvel({ x: 0, y: 0.5, z: 22 }, true)
    response(1 / 60)
  }
  launch(-1.97, 10, 4)
  assert.equal(response.stats.hits, 0)
  launch(-4, 10, 0.97)
  assert.equal(response.stats.hits, 0)
  launch(-1.97, 8, 0.97)
  for (let i = 0; i < 60; i++) {
    car.body.setTranslation({ x: -1.97, z: 8 + i * 0.1, y: 0.97 }, true)
    response(1 / 60)
  }
  const v = car.body.linvel()
  assert.equal(response.stats.hits, 1)
  assert(Math.abs(v.z - 22 * 0.97) < 1e-4 && v.y === 0.5)
  launch(0.8, -0.96, 0.95)
  assert.equal(response.stats.hits, 2)
  p.destroy()
}
// No brake trap in a row of loose props. Use actual chassis velocities
// without the engine stepping so any added lateral/vertical impulse is clear.
{
  const p = rig(),
    { car, g, response } = p
  const pile = Array.from({ length: 48 }, (_, i) => ({
    x: 0,
    z: i * 0.22,
    kind: 'drum',
  }))
  g.landmarkColliders = landmarkContacts(
    p.sim,
    p.world,
    [],
    () => [],
    () => 0,
    () => 0,
    pile,
  )
  const launch = (y) => {
    car.warpTo(0, 0, 0, y)
    car.body.setLinvel({ x: 3, y: 1, z: 22 }, true)
    response(1 / 60)
  }
  launch(5)
  assert.equal(response.stats.loss, 0)
  launch(0.95)
  assert.equal(response.stats.hits, 1)
  for (let i = 0; i < 150; i++) response(1 / 60)
  assert.equal(response.stats.hits, 1)
  launch(0.95)
  for (let i = 1; i <= 35; i++) {
    car.body.setTranslation({ x: 0, y: 0.95, z: i * 0.35 }, true)
    response(1 / 60)
  }
  let v = car.body.linvel()
  assert.ok(
    v.z >= 22 * 0.91 &&
      v.z < 21 &&
      Math.abs(v.x / v.z - 3 / 22) < 1e-6 &&
      v.y === 1,
    JSON.stringify(v),
  )
  car.warpTo(0, 0, 0, 0.95)
  car.body.setLinvel({ x: 0, y: 0, z: -0.91 }, true)
  response(1 / 60)
  assert.equal(response.stats.loss, 0)
  g.landmarkColliders = []
  launch(0.95)
  assert.equal(response.stats.loss, 0)
  const matrix = { elements: { 12: 0, 13: 0, 14: 0 } }
  assert.ok(!rockContact(g, matrix, 1.6, 0.7))
  assert.ok(rockContact(g, matrix, 2.2, 1.5))
  response(1 / 60)
  assert.equal(response.stats.loss, 0.049)
  const scene = eventContacts(g)
  const previous = g.world.colliders.len()
  scene.parked({ x: 0, y: 1.2, z: 0 }, { x: 0, y: 0, z: 0, w: 1 })
  assert.equal(g.world.colliders.len(), previous + 1)
  scene.dispose()
  assert.equal(g.world.colliders.len(), previous)
  p.destroy()
}
// Use the production vertex coordinates and renderer scale, then count the
// actual Rapier shapes after LOD changes and movement across cell edges.
{
  const p = rig(),
    { g, car, response } = p
  const file = fs.readFileSync('assets/field/shale.mesh'),
    n = file.readUInt32LE()
  const geo = new BufferGeometry()
  const a = new Float32Array(3 * n)
  for (let i = 0; i < n; i++)
    for (let j = 0; j < 3; j++)
      a[i * 3 + j] = file.readInt16LE(8 + i * 14 + j * 2) / 32000
  geo.setAttribute('position', new BufferAttribute(a, 3))
  geo.scale(0.59, 0.59 * 0.97, 0.59)
  const scale = 4.09
  const rock = {
    x: 0,
    z: 0,
    species: 'rock',
    version: 1,
    scale,
    pose: new Matrix4()
      .makeScale(scale, scale * 1.02, scale)
      .setPosition(0, -0.12 * scale, 0),
  }
  g.settings.region = 'liwa'
  seatStone(g, rock, geo, 1.02, 0.12)
  assert.ok(rock.boulder)
  const low = { x: 0, z: 0, scale }
  seatStone(g, low, geo, 0.73, 0.12)
  assert.ok(!low.boulder)
  const gate = routes.liwa.gates[0]
  const protectedRock = { x: gate.x, z: gate.z, scale }
  seatStone(g, protectedRock, geo, 1.02, 0.12)
  assert.ok(!protectedRock.boulder && protectedRock.scale < 2)
  g.birds = { mesh: { visible: true }, impacts: { actors: [] } }
  g.extreme = { enabled: false }
  g.scatter = {
    meshes: { rock: { geometry: geo } },
    group: { visible: true },
    visitNearby(x, z, fn) {
      if (Math.abs(z) < 18) fn(rock)
    },
  }
  const baseline = g.world.colliders.len()
  const count = () => g.world.colliders.len() - baseline
  car.warpTo(0, -8, 0, 1)
  response(1 / 60)
  assert.equal(count(), 1)
  rock.version++
  response(1 / 60)
  assert.equal(count(), 1)
  car.warpTo(0, 34, 0, 1)
  assert.equal(count(), 0)
  response(1 / 60)
  assert.equal(count(), 0)
  car.warpTo(0, -6, 0, 1)
  g.scatter.group.visible = false
  response(1 / 60)
  assert.equal(count(), 0)
  let names
  g.photo = { active: false }
  g.extremeCollisions = {
    proxies: new Map([[1, 1]]),
    sync(src) {
      names = src.map((v) => v.name)
    },
    clear() {
      names = []
    },
  }
  g.impactSources = () =>
    ['day', 'night', 'birds', 'camels', 'gazelles'].map((name) => ({ name }))
  syncTraffic(g, false)
  assert.deepEqual(names, ['day', 'night'])
  g.extreme.enabled = true
  syncTraffic(g, false)
  assert.deepEqual(names, ['day', 'night', 'camels'])
  syncTraffic(g, true)
  assert.deepEqual(names, [])
  geo.dispose()
  p.destroy()
}
console.log(
  'Scenery · 4 bodies, 65/184 km/h, hard stops, single taps, air clearance, pile limit, resets & disposal',
)
