// Check the actual 48 Wadi placements. A profile can be asymmetric, but
// no ledge may cross the next bed or reach the playable channel.
import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import { readFileSync } from 'node:fs'
import { wadi } from '../src/wadi.js'
import { canyon } from '../src/geology.js'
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
  gap = Infinity
const point = new T.Vector3()
world.traverse((o) => {
  if (o.name !== 'Weathered sandstone') return
  count++
  const { position, normal } = o.geometry.attributes
  const profile = terrain.peaks[count - 1]
  const columns = profile.rim.length / 2
  assert.equal((position.count - 1) % columns, 0)
  assert.ok(normal.array.every(Number.isFinite))
  assert.ok(profile.rim.every(Number.isFinite))
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i)
    if (i >= columns && i < position.count - 1)
      assert.ok(point.y > position.getY(i - columns) + 0.07)
    point.applyMatrix4(o.matrix)
    gap = Math.min(gap, Math.abs(wadi.side(point.x, point.z)))
  }
})
assert.equal(count, 48)
assert.ok(gap > 20)
let depth = Infinity
for (const rock of terrain.chaseRocks) {
  let base = Infinity
  for (let i = 0; i < rock.shell.length; i += 3) {
    point.fromArray(rock.shell, i).applyMatrix4(rock.matrix)
    base = Math.min(base, point.y - ground(point.x, point.z))
  }
  depth = Math.min(depth, -base)
}
assert.ok(terrain.chaseRocks.length > 500 && depth > 0.35)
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
