// Check the actual 48 Wadi placements. A profile can be asymmetric, but
// no ledge may cross the next bed or reach the playable channel.
import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import { readFileSync } from 'node:fs'
import { wadi } from '../src/wadi.js'
import { canyon, washStones } from '../src/geology.js'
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
  globalThis.window = { Desert: { wadi } }
  const game = {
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
area.dispose()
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
  const stones = washStones({ terrain: t })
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
