// Check the actual 48 Wadi placements. A profile can be asymmetric, but
// no ledge may cross the next bed or reach the playable channel.
import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import { readFileSync } from 'node:fs'
import { gates, wadi } from '../src/wadi.js'
import { wadiScene } from '../src/wadi-scene.js'
import { footing } from '../src/footing.js'
import { canyon, bankStones } from '../src/geology.js'
import { fieldHash } from '../src/field.js'
import { readTalus } from '../src/talus.js'

const data = readFileSync('dist/field/talus.mesh')
const lib = {
  wallMap: null,
  wallNormal: null,
  talus: readTalus(Uint8Array.from(data).buffer),
}
for (const [name, shell] of Object.entries(lib.talus))
  lib[name] = { geometry: shell.near }
const world = new T.Group()
const before = globalThis.window
let area
const terrain = {}
const ground = (x, z) => wadi.height(x, z, () => 32)
try {
  globalThis.window = { Desert: { wadi, mobile: true } }
  const game = {
    rig: { renderer: { isWebGLRenderer: true } },
    terrain,
    groundAt: ground,
    regionPois: () => [],
  }
  area = canyon(
    game,
    null,
    world,
    null,
    'fossilrock',
    lib,
    fieldHash,
    (parent, source, cap, name) => {
      const mesh = new T.InstancedMesh(source.geometry, source.material, cap)
      mesh.name = name
      parent.add(mesh)
      return mesh
    },
  )
} finally {
  if (before === undefined) delete globalThis.window
  else globalThis.window = before
}
let count = 0,
  gap = Infinity,
  shared,
  bytes = 0
const point = new T.Vector3()
world.traverse((o) => {
  if (o.name !== 'Weathered sandstone') return
  count++
  const { position, normal } = o.geometry.attributes
  const profile = terrain.peaks[count - 1]
  const columns = profile.rim.length / 2
  const { index, drawRange, attributes } = o.geometry
  if (!shared) {
    shared = index
    bytes += index.array.byteLength
    const near = index.array.subarray(0, drawRange.count)
    const far = index.array.subarray(drawRange.count)
    assert.ok(near.length <= 1800 * 3 && far.length <= 940 * 3)
    assert.ok(index.array.every((i) => i < position.count))
    // Both detail levels use the same contact rings and roof.
    const strip = (columns - 1) * 6
    assert.deepEqual(near.slice(0, strip * 2), far.slice(0, strip * 2))
    assert.deepEqual(near.slice(-1.5 * strip), far.slice(-1.5 * strip))
  }
  assert.equal(shared, index)
  for (const a of Object.values(attributes)) bytes += a.array.byteLength
  assert.equal((position.count - 1) % columns, 0)
  assert.ok(normal.array.every(Number.isFinite))
  assert.ok(profile.rim.every(Number.isFinite))
  assert.deepEqual(profile.rim.slice(-2), profile.rim.slice(0, 2))
  assert.ok(profile.grid.some((h) => h > o.position.y))
  for (let i = 0; i < position.count - 1; i += columns) {
    for (const attr of [position, normal, attributes.color]) {
      const a = i * attr.itemSize
      const b = (i + columns - 1) * attr.itemSize
      assert.deepEqual(
        attr.array.subarray(a, a + attr.itemSize),
        attr.array.subarray(b, b + attr.itemSize),
      )
    }
  }
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i)
    if (i >= columns && i < position.count - 1)
      assert.ok(point.y > position.getY(i - columns) + 0.07)
    point.applyMatrix4(o.matrix)
    if (i < columns * 2) assert.ok(point.y < ground(point.x, point.z) - 0.45)
    gap = Math.min(gap, Math.abs(wadi.side(point.x, point.z)))
  }
})
assert.equal(count, 48)
assert.ok(bytes < 1.25 * 1024 * 1024)
assert.ok(gap > 20)
let depth = Infinity,
  fitted = 0
const normal = new T.Vector3()
for (const rock of terrain.chaseRocks) {
  if (rock.slopeX !== undefined && rock.shell.length <= 55 * 3) {
    // Flat debris has only a small local cant in the downhill plane.
    const up = normal.setFromMatrixColumn(rock.matrix, 1).normalize()
    point.set(-rock.slopeX, 1, -rock.slopeZ).normalize()
    assert.ok(up.dot(point) >= Math.cos(0.071))
    fitted++
  }
  let base = Infinity
  for (let i = 0; i < rock.shell.length; i += 3) {
    point.fromArray(rock.shell, i).applyMatrix4(rock.matrix)
    base = Math.min(base, point.y - ground(point.x, point.z))
  }
  depth = Math.min(depth, -base)
}
assert.ok(terrain.chaseRocks.length > 500 && depth > 0.35)
assert.ok(fitted > 150)
console.log('Wadi cliff bytes', bytes, 'bank-aligned slabs', fitted)
console.log(
  'Wadi debris · minimum burial',
  depth.toFixed(2),
  'm across',
  terrain.chaseRocks.length,
  'shells',
)
const first = world.getObjectByName('Weathered sandstone')
assert.equal(first.material, lib.rockFinish)
let released = 0
first.geometry.addEventListener('dispose', () => released++)
first.material.addEventListener('dispose', () => released++)
area.dispose()
assert.equal(released, 1, 'Only local geometry should leave with the region')
lib.rockFinish.dispose()
assert.equal(released, 2)
assert.equal(world.children.length, 0)
assert.equal(terrain.chaseRocks.length, 0)
console.log(
  'Wadi Sabr · 48 shelf profiles, minimum radial clearance',
  gap.toFixed(2),
  'm',
)

// A lower-detail Wadi tile needs a consistent change in render height,
// chase clearance and contact projection. Unchanged tiles stay untouched.
{
  const chunks = new Map()
  const t = { chunks, revision: 0, distant: { version: 1, height: () => 26 } }
  const stones = bankStones({ terrain: t })
  const rock = {
    matrix: new T.Matrix4().makeTranslation(-55, 28, 7),
    x: -55,
    z: 7,
    bounds: new T.Sphere(new T.Vector3(-55, 30, 7), 3),
    drawn: true,
  }
  const shadow = { floor: 29, top: 33, matrix: rock.matrix }
  stones.add(rock, shadow.floor, shadow)
  function check(floor) {
    assert.ok(stones.update())
    assert.equal(shadow.floor, floor)
    assert.equal(shadow.top, floor + 4)
    assert.equal(shadow.matrix.elements[13], floor - 1)
    assert.equal(rock.bounds.center.y, floor + 1)
    assert.equal(stones.update(), false)
  }
  check(26)
  const geometry = new T.BufferGeometry()
  geometry.userData.resolution = 1
  const y = new Float32Array(12).fill(32)
  geometry.setAttribute('position', new T.BufferAttribute(y, 3))
  const tile = { mesh: { geometry }, revision: ++t.revision }
  chunks.set('-1,0', tile)
  check(32)
  y.fill(31)
  t.revision++
  assert.equal(stones.update(), false)
  tile.revision = ++t.revision
  check(31)
  chunks.clear()
  t.revision++
  check(26)
}

// Exercise the actual sector buffers with a no-op atlas canvas. Test all
// four corners of every barrier against the two-metre driving surface.
{
  const scene = new T.Scene()
  const saved = globalThis.document
  const ctx = new Proxy({}, { get: () => () => {} })
  const g = { rig: { scene }, terrain: { chunks: new Map() }, groundAt: ground }
  try {
    globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
    wadiScene(g)
  } finally {
    if (saved === undefined) delete globalThis.document
    else globalThis.document = saved
  }
  const panels = scene.getObjectByName('Wadi Sabr').children
  assert.equal(panels.length, 12)
  assert.equal(new Set(panels.map((m) => m.material)).size, 2)
  let bytes = 0,
    triangles = 0,
    corners = 0,
    depth = Infinity
  for (const { geometry, material } of panels) {
    const { index, attributes } = geometry
    const { position, normal, uv, color } = attributes
    assert.equal(Boolean(uv), Boolean(material.map))
    assert.equal(Boolean(color), material.vertexColors)
    assert.ok(index.array.every((i) => i < position.count))
    triangles += index.count / 3
    for (const attribute of [index, ...Object.values(attributes)]) {
      bytes += attribute.array.byteLength
      assert.ok(attribute.array.every(Number.isFinite))
    }
    assert.equal(normal.count, position.count)
    for (let k = 0; k < normal.count; k++) {
      point.fromBufferAttribute(normal, k)
      assert.ok(Math.abs(point.lengthSq() - 1) < 0.001)
    }
    if (uv) assert.ok(uv.array.every((t) => t >= 0 && t <= 1))
  }
  // Find the eight plinths at each gate by position, independent of
  // vertex order. The base is wider than the cap on both sides.
  for (const [i, gate] of gates.entries()) {
    const p = wadi.point(gate.s)
    const { position } = panels[2 * Math.floor(i / 4)].geometry.attributes
    const feet = new Set()
    for (let k = 0; k < position.count; k++) {
      point.fromBufferAttribute(position, k)
      const dx = point.x - p.x,
        dz = point.z - p.z
      const lateral = dx * Math.cos(gate.a) + dz * Math.sin(gate.a)
      const along = dz * Math.cos(gate.a) - dx * Math.sin(gate.a)
      if (
        Math.abs(lateral) > gate.width + 7 ||
        Math.abs(Math.abs(along) - 0.49) > 0.001
      )
        continue
      feet.add(point.x + ',' + point.z)
      depth = Math.min(
        depth,
        footing(g, point.x, point.z, new T.Vector3()) - point.y,
      )
    }
    assert.equal(feet.size, 32)
    corners += feet.size
  }
  assert.ok(depth > 0.05)
  assert.ok(triangles < 12000 && bytes < 720000)
  console.log(
    'Wadi gates',
    triangles,
    'triangles',
    bytes,
    'bytes',
    corners,
    'corners, minimum burial',
    depth.toFixed(3),
  )
}
