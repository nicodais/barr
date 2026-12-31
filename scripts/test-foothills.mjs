import { seatConvoy, trafficHeight } from '../src/convoy-ground.js'
import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import { footing, seatScatter } from '../src/footing.js'
import { foothills } from '../src/foothills.js'
import { sandFans } from '../src/roost.js'
import { deliveryDistrict } from '../src/delivery.js'

const chunks = new Map()
const terrain = {
  chunks,
  group: new T.Group(),
  material: new T.MeshBasicMaterial(),
  pending: [],
  profile: { viewDistance: 448 },
  revision: 1,
}
const vertices = new Float32Array([0, 1, 0, 0, 2, 0, 0, 3, 0, 0, 6, 0])
const rock = { x: -32, z: 32, rotation: 0.4, scale: 1, species: 'rock' }
const stones = new T.InstancedMesh(new T.BoxGeometry(), terrain.material, 4)
const g = {
  terrain,
  groundAt: (x, z) => x - 2 * z,
  rig: { scene: new T.Scene(), fog: { near: 127, far: 421 } },
  settings: { region: 'liwa' },
  scatter: {
    dummy: new T.Object3D(),
    cells: new Map([['test', [rock]]]),
    meshes: { rock: stones },
    update() {
      if (this.dirty) this.rebuildInstances()
      this.dirty = false
    },
  },
}
const normal = new T.Vector3()
assert.equal(footing(g, -32, 32, normal), -96)
assert.ok(normal.distanceTo(new T.Vector3(-1, 1, 2).normalize()) < 1e-6)
const surface = {
  revision: 1,
  mesh: {
    geometry: {
      attributes: { position: { array: vertices } },
      userData: { resolution: 1 },
    },
  },
}
chunks.set('-1,0', surface)
assert.equal(footing(g, -32, 32, normal), 3.25)
assert.equal(footing(g, -96, 96, normal), 2.75)
seatScatter(g)
assert.equal(stones.count, 1)
const height = rock.pose.elements[13]
vertices[1] += 2
surface.revision = ++terrain.revision
g.scatter.update(0, 0)
assert.ok(Math.abs(rock.pose.elements[13] - height - 0.5) < 1e-6)
{
  const sites = deliveryDistrict({}).pois
  g.regionPois = () => sites
  for (const loc of sites) {
    const { x, z } = loc.service.cafe
      ? loc
      : { x: loc.x + loc.service.x, z: loc.z + loc.service.z }
    const prop = (d) => ({
      x: x + d,
      z,
      rotation: 0.3,
      scale: 1,
      species: 'rock',
    })
    const near = prop(0.4),
      edge = prop(5)
    const row = [near, edge]
    g.scatter.cells.set('refill', row)
    g.scatter.rebuildInstances()
    g.scatter.rebuildInstances()
    assert.deepEqual(row.slice(), [edge])
    assert.equal(near.pose, undefined)
    assert(edge.seated)
    assert.equal(stones.count, 2)
  }
  g.scatter.cells.delete('refill')
  g.scatter.rebuildInstances()
}
// A mobile asset wait can begin before the chase camera has a position.
// The first horizon tile must be within range of the spawn, even on a
// distant part of the map, and stay available to the regular update.
{
  const car = {
    ...g,
    terrain: { ...terrain, chunks: new Map() },
    rig: { scene: new T.Scene(), fog: { near: 127, far: 421 } },
    curPos: { x: 2400, z: -1900 },
    renderPos: { x: 0, z: 0 },
    timeOfDay: { state: { fogFar: 880, haze: 0.1 } },
  }
  const sites = new Set()
  const extend = foothills(
    car,
    (cx, cz) => {
      const key = cx + ',' + cz
      assert(!sites.has(key))
      sites.add(key)
      assert(Math.hypot(cx * 128 + 64 - 2400, cz * 128 + 64 + 1900) < 1089)
      const geo = new T.BufferGeometry()
      for (const key of ['position', 'color', 'normal'])
        geo.setAttribute(
          key,
          new T.BufferAttribute(new Float32Array(81 * 3), 3),
        )
      return geo
    },
    true,
  )
  assert(car.terrain.distant.loading)
  car.terrain.distant.prefill()
  assert(sites.size > 0)
  const expected = new Set()
  const { x, z } = car.curPos
  for (let i = -4; i < 4; i++) {
    for (let j = -4; j < 4; j++) {
      const cx = Math.round(x / 128) + i
      const cz = Math.round(z / 128) + j
      const dist = Math.hypot(cx * 128 + 64 - x, cz * 128 + 64 - z)
      if (dist >= terrain.profile.viewDistance - 186)
        expected.add(cx + ',' + cz)
    }
  }
  for (let i = 0; car.terrain.distant.primeLight(); i++) assert(i < 64)
  assert.deepEqual(sites, expected, 'Complete the opening atlas first')
  assert(car.terrain.distant.loading)
  extend(car.timeOfDay.state, car.curPos)
  assert(sites.size > expected.size)
}

let builds = 0
const outer = foothills(g, (cx, cz, res, edges, previous) => {
  ++builds
  assert.equal(res, 8)
  const geo = previous || new T.BufferGeometry()
  if (!previous)
    for (const key of ['position', 'color', 'normal']) {
      geo.setAttribute(key, new T.BufferAttribute(new Float32Array(153 * 3), 3))
    }
  for (let i = 0; i <= 8; i++)
    for (let j = 0; j <= 8; j++)
      geo.attributes.position.setXYZ(
        i * 9 + j,
        cx * 128 + 16 * i,
        1,
        cz * 128 + 16 * j,
      )
  return geo
})
const mesh = g.rig.scene.getObjectByName('Outer dunes')
const geo = mesh.geometry
const eye = new T.Vector3(5, 3, -5)
const tick = () => {
  g.rig.fog.near = 127
  g.rig.fog.far = 421
  outer({ fogFar: 880, haze: 0.1 }, eye)
}
function verify() {
  const count = geo.drawRange.count
  assert.ok(count > 30000 && count <= geo.index.count)
  const lookup = new Set()
  const pos = geo.attributes.position
  for (let i = 0; i < count; i += 384) {
    const v = geo.index.array[i]
    assert.equal(v % 81, 0)
    const x = pos.getX(v),
      z = pos.getZ(v)
    const id = x / 128 + ',' + z / 128
    assert.ok(Math.hypot(x + 64 - eye.x, z + 64 - eye.z) <= 1088)
    assert.ok(!lookup.has(id) && !chunks.get(id)?.mesh)
    lookup.add(id)
  }
  assert.ok(pos.updateRanges.length <= 64)
  return lookup
}
for (let i = 0; i < 300; i++) tick()
const total = builds
const keys = verify()
// The outer mesh here is perfectly flat at 1m, while the analytic dune
// has a steep slope. Traffic must rest on the triangles on screen.
for (const key of keys) {
  const [cx, cz] = key.split(',').map(Number)
  const x = cx * 128 + 64,
    z = cz * 128 + 64
  assert.equal(trafficHeight(g, x, z), 1)
  const pose = seatConvoy(g, { x, z, fx: 0, fz: 1 })
  assert(Math.abs(pose.y - 0.985) < 1e-6 && !pose.pitch && !pose.roll)
}
// Full range of headings on compound banks and at a sharp ridge.
for (const groundAt of [
  (x, z) => 0.46 * x - 0.77 * z,
  (x, z) => 7 - Math.abs(x) * 0.63 + z * 0.15,
]) {
  const road = { terrain: { chunks: new Map() }, groundAt }
  for (let i = 0; i < 128; i++) {
    const yaw = (Math.PI * i) / 64
    const p = seatConvoy(road, {
      x: 0.55,
      z: 12,
      fx: Math.sin(yaw),
      fz: Math.cos(yaw),
    })
    const rotation = new T.Euler(p.pitch, yaw, p.roll, 'YXZ')
    for (const x of [-0.8, 0.8])
      for (const z of [-1.45, 1.45]) {
        const v = new T.Vector3(x, 0, z).applyEuler(rotation)
        const y = groundAt(p.x + v.x, p.z + v.z)
        assert(p.y + v.y >= y - 0.01501)
      }
    assert(p.y + 0.25 >= groundAt(p.x, p.z) - 0.01501)
  }
}
// The atmospheric atlas is independent of the drawing frustum. Pan a
// camera across the tile seam and check every point in the hidden slots.
{
  const tiles = terrain.distant
  const p = geo.attributes.position
  const viewport = new T.Frustum(),
    proj = new T.Matrix4(),
    point = new T.Vector3()
  const cam = new T.PerspectiveCamera(64, 1, 0.12, 2480)
  const version = tiles.version
  let submissions = 0,
    totalTriangles = 0,
    pointsChecked = 0
  assert.equal(geo.index.array.BYTES_PER_ELEMENT, 2)
  let mirror = geo.index.array.slice()
  for (let step = 0; step < 96; step++) {
    if (step === 48) {
      // The WebGPU backend replaces the initial 16-bit buffer on upload.
      // A captured reference to that old array leaves the horizon frozen.
      geo.index.array = Uint32Array.from(geo.index.array)
      mirror = geo.index.array.slice()
      geo.index.clearUpdateRanges()
    }
    const phase = ((step % 24) * Math.PI) / 12
    cam.aspect = [0.43, 1, 2.21, 1.75][Math.floor(step / 24)]
    cam.coordinateSystem =
      step % 2 ? T.WebGPUCoordinateSystem : T.WebGLCoordinateSystem
    cam.position.set(
      eye.x + Math.cos(phase) * 121,
      48,
      eye.z + Math.sin(phase) * 68,
    )
    cam.rotation.set(
      -0.09 + Math.cos(phase) * 0.18,
      phase,
      Math.sin(phase) * 0.54,
      'YXZ',
    )
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    viewport.setFromProjectionMatrix(
      proj.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse),
      cam.coordinateSystem,
    )
    tiles.submit(viewport)
    const indexVersion = geo.index.version
    tiles.submit(viewport)
    assert.equal(indexVersion, geo.index.version)
    assert.equal(version, tiles.version)
    if (step % 4 !== 1) {
      for (const { start, count } of geo.index.updateRanges)
        mirror.set(geo.index.array.subarray(start, start + count), start)
      assert.deepEqual(mirror, geo.index.array)
      geo.index.clearUpdateRanges()
    }
    const slots = new Set()
    for (let j = 0; j < geo.drawRange.count; j += 384)
      slots.add(geo.index.array[j])
    let found = 0
    tiles.sample((_, x, z, start) => {
      found++
      assert(keys.has(x + ',' + z))
      if (slots.has(start / 3)) return
      for (let i = 0; i < 81; i++) {
        point.fromBufferAttribute(p, i + start / 3)
        if (viewport.containsPoint(point)) assert.fail('Distant dune clipped')
        pointsChecked++
      }
    })
    assert.equal(found, keys.size)
    submissions += geo.drawRange.count / 3
    totalTriangles += keys.size * 128
  }
  assert.ok(submissions < totalTriangles * 0.55)
  assert.equal(geo.index.array.BYTES_PER_ELEMENT, 4)
  tiles.submit(null)
  assert.deepEqual(verify(), keys)
  console.log('Distant tiles', { pointsChecked, submissions, totalTriangles })
}
assert.equal(g.rig.fog.far, 920)
for (let i = 0; i < 100; i++) tick()
assert.equal(builds, total)
const key = [...keys][0]
chunks.set(key, surface)
tick()
assert.equal(verify().size, keys.size - 1)
// Move far enough to queue five inner backups and a distant arc. At
// most three slots fill in a tick. The local meshes already cover the
// inner gaps but the unbuilt outer arc must still be concealed.
eye.set(133, 3, 123)
for (let x = -3; x <= 4; x++)
  for (let z = -3; z <= 4; z++)
    if (Math.hypot(x * 128 + 64 - eye.x, z * 128 + 64 - eye.z) < 420)
      chunks.set(x + ',' + z, surface)
tick()
assert(terrain.distant.loading)
assert(g.rig.fog.far > 780 && g.rig.fog.far < 800)
chunks.clear()
for (let i = 0; i < 12; i++) {
  eye.x = -320 * i
  eye.z = 150 * i
  for (let j = 0; j < 264; j++) tick()
  verify()
}
assert.equal(geo, mesh.geometry)
g.settings.region = 'lahbab'
tick()
assert.ok(g.rig.fog.far < 920)
console.log(
  'Outer dunes and footing · negative coords, both triangle faces, LOD seating, horizon streaming & region reset',
)

const size = 193
terrain.surface = {
  pixels: new Uint8Array(size * size * 4).fill(128),
  time: 0,
  cx: 0,
  cz: 0,
  mesh: {
    geometry: {
      attributes: { position: { array: new Float32Array(size * size * 3) } },
    },
  },
  uniforms: { uContactSize: { value: size } },
}
terrain.sand = { uWind: { value: new T.Vector2(1, 0) } }
const spray = (g.sandSpray = {
  positions: new Float32Array(48 * 4 * 10 * 3),
  uv: new Float32Array(48 * 4 * 10 * 2),
  indices: new Uint16Array(48 * 4 * 9 * 6),
  mesh: new T.Mesh(),
  geometry: new T.BufferGeometry(),
  clear() {
    this.geometry.setDrawRange(0, 0)
  },
})
spray.geometry.setAttribute(
  'position',
  new T.BufferAttribute(spray.positions, 3),
)
spray.geometry.setAttribute('uv', new T.BufferAttribute(spray.uv, 2))
spray.geometry.setIndex(new T.BufferAttribute(spray.indices, 1))
Object.assign(g, {
  photo: { active: false },
  extreme: { destroyed: false },
  view: {},
  sunDir: new T.Vector3(1, 1, 0),
  chase: { camera: { position: new T.Vector3(0, 3, -7) } },
  renderPos: new T.Vector3(),
  airborneColor: new T.Color(0xd08e56),
})
sandFans(g)
const contacts = Array.from({ length: 4 }, (_, i) => ({
  contact: true,
  x: i % 2 ? 0.9 : -0.9,
  contactX: i % 2 ? 0.9 : -0.9,
  contactY: 0,
  contactZ: 0,
  normalX: 0,
  normalY: 1,
  normalZ: 0,
  surfaceSoftness: 0.9,
}))
const heading = new T.Vector3(0, 0, 1)
function checkFan() {
  const geo = spray.geometry
  const rgba = geo.attributes.color.array
  const indices = spray.indices
  const n = geo.drawRange.count
  if (!n) return
  assert.equal(geo.index.updateRanges[0].count, n)
  for (let j = 0; j < n; j += 3)
    assert(
      rgba[4 * indices[j] + 3] ||
        rgba[4 * indices[j + 1] + 3] ||
        rgba[4 * indices[j + 2] + 3],
      'Fully faded spray triangle',
    )
  // On this unbroken straight, every visible face joining consecutive
  // rows of each tyre must survive in its original winding and order.
  const vertices = geo.attributes.position.updateRanges[0].count / 3
  const expected = []
  for (let k = 10; k < vertices; k++) {
    if (
      k % 10 === 9 ||
      spray.positions[k * 3] * spray.positions[(k - 10) * 3] < 0
    )
      continue
    for (const face of [
      [k - 10, k, k - 9],
      [k - 9, k, k + 1],
    ])
      if (face.some((i) => rgba[i * 4 + 3])) expected.push(...face)
  }
  assert.deepEqual(Array.from(indices.subarray(0, n)), expected)
}
const move = (step, bike = false) => {
  terrain.surface.time += step
  terrain.surface.cz += step * 30
  for (const wheel of contacts) wheel.contactZ += step * 30
  spray.update(step, contacts, 30, 0.8, 0.23, 0.25, heading, bike, 0, 1)
}
for (const hz of [20, 30, 60, 90, 144]) {
  spray.clear()
  for (const wheel of contacts) wheel.contact = true
  for (let i = 0; i < hz; i++) move(1 / hz)
  const count = spray.geometry.drawRange.count
  assert.ok(spray.mesh.visible && count > 1000 && count <= spray.indices.length)
  checkFan()
  for (const arr of [
    spray.positions,
    spray.uv,
    spray.geometry.attributes.color.array,
  ])
    assert.ok(arr.every(Number.isFinite))
  assert.ok(
    spray.geometry.attributes.color.array.some(
      (v, i) => i % 4 === 3 && v > 0.2,
    ),
  )
  assert.ok(spray.positions.some((v, i) => i % 3 === 1 && v > 0.5))
  assert.ok(
    spray.indices
      .subarray(0, count)
      .every((x) => x < spray.positions.length / 3),
  )
  for (const wheel of contacts) wheel.contact = false
  for (let i = 0; i < hz; i++) move(1 / hz)
  assert.equal(spray.mesh.visible, false)
  for (const wheel of contacts) wheel.contact = true
  for (let i = 0; i < hz; i++) move(1 / hz, true)
  assert.ok(
    spray.geometry.drawRange.count > 0 &&
      spray.geometry.drawRange.count < count,
  )
}
console.log(
  'Ballistic fans · 20–144 Hz, bounded buffers, liftoff, touchdown & single track',
)
