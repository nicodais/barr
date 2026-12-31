import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import { tile, park, localTracks, Tracks } from '../src/stream.js'
import { pacer } from '../src/performance.js'
import { compact } from '../src/compact.js'

// Once warm, moving through an arbitrary number of terrain cells should not
// allocate more meshes or GPU attributes, regardless of the order of LODs.
const terrain = { group: new T.Group(), material: new T.MeshBasicMaterial() }
const ids = new Set(),
  buffers = new Set()
const make = (x, z, n, edges, existing) => {
  const geo = existing || new T.PlaneGeometry(1, 1, n, n)
  assert.equal(geo.attributes.position.count, (n + 1) ** 2)
  return geo
}
for (let i = 0; i < 1000; i++) {
  const mesh = tile(terrain, { cx: i, cz: -i }, 8 << i % 4, {}, make, T.Mesh)
  ids.add(mesh.id)
  buffers.add(mesh.geometry.attributes.position.array)
  terrain.group.add(mesh)
  park(terrain, mesh)
}
assert.equal(ids.size, 4)
assert.equal(buffers.size, 4)
assert.equal(terrain.group.children.length, 0)

// Check eviction, writes spanning the origin and expiration without motion.
const key = (x, z) => (x + 32768) * 65536 + z + 32768
const bed = {
  cx: 0,
  cz: 0,
  pixels: new Uint8Array(193 * 193 * 4),
  uniforms: { uContactSize: { value: 193 } },
  texture: {},
  stats: {},
  time: 0,
  writePixel(i, c) {
    this.pixels[i * 4 + 1] = c.level
  },
}
localTracks(bed)
const marks = bed.marks
for (let i = 0; i < 52000; i++)
  marks.set(key(i - 26000, -444), { time: 0, level: 63 })
assert.ok(marks.size <= 24000 && marks.size >= 22000)
assert.ok(!marks.has(key(-26000, -444)))
assert.equal(
  [...marks.bins.values()].reduce((sum, bin) => sum + bin.size, 0),
  marks.size,
)
marks.set(key(-96, -96), { time: 1, level: 18 })
marks.set(key(96, 96), { time: 1, level: 24 })
marks.set(key(97, 96), { time: 1, level: 26 })
marks.set(key(0, 0), { time: 1, level: 30 })
marks.set(key(-96, -96), { time: 180, level: 55 })
bed.time = 180
bed.upload()
assert.equal(bed.stats.cells, 3)
assert.equal(bed.pixels[1], 55)
assert.equal(bed.pixels.at(-3), 24)
assert.equal(bed.pixels[(96 * 193 + 96) * 4 + 1], 30)
assert.deepEqual([...bed.pixels.slice(4, 8)], [128, 0, 128, 128])
bed.time = 242
bed.upload()
assert.equal(marks.size, 1)
assert.equal(bed.stats.cells, 1)
marks.clear()
assert.equal(marks.bins.size, 0)

// A rear tyre deepens the track before a texture upload. Refresh its
// age without invalidating the bin or letting another cell live too long.
{
  const a = key(-1, 1)
  const b = key(-2, 1)
  const cut = marks.take()
  assert.equal(cut.motion, -1)
  cut.level = 13
  cut.time = 1
  marks.set(a, cut)
  marks.set(b, { time: 2, level: 15 })
  const bin = marks.bins.values().next().value
  cut.level = 35
  cut.time = 100
  marks.set(a, cut)
  assert.deepEqual([...marks.keys()], [b, a])
  assert.equal(bin.size, 2)
  assert.equal(bin.get(a), cut)
  bed.time = 243
  bed.upload()
  assert.equal(marks.size, 1)
  assert.equal(bin.size, 1)
  assert.equal(bed.pixels[(97 * 193 + 95) * 4 + 1], 35)
  marks.delete(a)
  assert.equal(marks.take(), cut)
  assert.equal(marks.bins.size, 0)
}

// Drive back through a full trail in both directions. Age, replacement,
// 8 m block boundaries and partial eviction must agree with the original
// ordered world keys, including opposite quadrants with equal local keys.
{
  const marks = new Tracks()
  const reference = new Map()
  const write = (k, level) => {
    const old = reference.get(k)
    const cell = old && level % 3 ? old : marks.take()
    cell.level = level
    marks.set(k, cell)
    reference.delete(k)
    reference.set(k, cell)
    if (reference.size > 24000) reference.delete(reference.keys().next().value)
    assert.equal(marks.size, reference.size, 'only evict one cell per new mark')
    if (old && old !== cell) assert(!old.present)
  }
  const compare = () => {
    assert.equal(marks.size, reference.size)
    assert.deepEqual([...marks.keys()], [...reference.keys()])
    let count = 0
    for (const [k, cell] of marks) {
      assert.equal(cell, reference.get(k))
      assert.equal(cell, marks.get(k))
      assert.equal(k, key(cell.i, cell.j))
      assert.ok(cell.present)
      count++
    }
    assert.equal(count, marks.size)
    assert.equal(
      [...marks.bins.values()].reduce((n, bin) => n + bin.size, 0),
      count,
    )
  }
  const path = (i) => key((i % 256) - 128, Math.floor(i / 256) - 64)
  for (let i = 0; i < 32000; i++) {
    write(path(i), i)
    if (i > 32 && i % 4 === 0) write(path(i - 32), i + 1)
  }
  compare()
  for (let i = 31999; i >= 0; i--) {
    if (i % 5) write(path(i), 64000 - i)
    else assert.equal(marks.delete(path(i)), reference.delete(path(i)))
  }
  for (const i of [-32769, -32768, -1, 0, 32767, 32768])
    for (const j of [-32768, -32, -1, 0, 31, 32, 32767]) write(key(i, j), 77777)
  compare()
  const kept = [...marks.values()]
  marks.clear()
  reference.clear()
  compare()
  assert(kept.every((c) => !c.present))
  const moving = marks.take()
  moving.motion = 0
  marks.set(key(-1, -1), moving)
  marks.delete(key(-1, -1))
  assert.notEqual(marks.take(), moving)
}

// Distinct UVs, normals and colours must survive exact re-indexing.
const soup = new T.BoxGeometry(4, 2, 3, 5, 4, 3).toNonIndexed()
const before = soup.clone()
compact(soup)
assert.ok(
  soup.index &&
    soup.attributes.position.count < before.attributes.position.count,
)
const restored = soup.toNonIndexed()
for (const [k, attr] of Object.entries(before.attributes))
  assert.deepEqual(restored.attributes[k].array, attr.array)

// Fast screens poll at 60 Hz, a late GPU returns to even intervals,
// and a sustained recovery can resume full speed.
for (const hz of [60, 90, 120]) {
  let tick,
    frames = 0
  const flow = pacer(
    true,
    (f) => {
      tick = f
    },
    true,
  )
  const action = () => {
    frames++
    flow.next(action)
  }
  flow.next(action)
  for (let f = 0; f < hz * 2; f++) tick((f * 1000) / hz)
  assert.equal(frames, 120)
  assert.equal(flow.target, 60)
  for (let f = 0; f < 15; f++) tick(2000 + (f * 1000) / 30)
  assert.equal(flow.target, 30)
  for (let f = 0; f < hz * 11; f++) tick(2500 + (f * 1000) / hz)
  assert.equal(flow.target, 60)
}
// Check the browser animation cadence and simulate a GPU falling behind.
let tick,
  calls = 0
const gate = pacer(
  true,
  (fn) => {
    tick = fn
  },
  false,
)
function draw() {
  calls++
  gate.next(draw)
}
gate.next(draw)
for (let t = 0; t < 240; t++) tick((t * 1000) / 120)
assert.equal(calls, 60)
const release = []
const queue = {
  onSubmittedWorkDone: () => new Promise((done) => release.push(done)),
}
gate.submitted(queue)
gate.submitted(queue)
gate.submitted(queue)
assert.equal(release.length, 2)
tick(2100)
assert.equal(calls, 60)
release[0]()
await Promise.resolve()
tick(2200)
assert.equal(calls, 61)
release[1]()
const desktop = pacer(false, (fn) => {
  tick = fn
})
let desktopCalls = 0
function animate() {
  desktopCalls++
  desktop.next(animate)
}
desktop.next(animate)
for (let t = 0; t < 10; t++) tick(t)
assert.equal(desktopCalls, 10)
desktop.submitted(queue)
desktop.submitted(queue)
tick(11)
assert.equal(desktopCalls, 10)
release[2]()
await Promise.resolve()
tick(12)
assert.equal(desktopCalls, 11)
release[3]()
console.log(
  'Verified terrain reuse, bounded tyre history, scenery buffers and mobile frame pacing.',
)

// The same footprint can receive both a tyre and falling material before
// upload. Verify last writer wins, deletion and recycled-cell safety.
{
  bed.cx = bed.cz = 0
  const dirty = bed.changed
  const mid = 96 * 193 + 96
  const patch = { time: 250, level: 28, motion: -1 }
  marks.set(key(0, 0), patch)
  dirty.add(mid, patch)
  dirty.add(mid, patch)
  dirty.add(mid, patch)
  patch.level = 63
  assert.equal(dirty.size, 1)
  assert.deepEqual([...dirty], [mid])
  dirty.flush(bed)
  assert.equal(bed.pixels[mid * 4 + 1], 63)
  marks.delete(key(0, 0))
  const newCell = { time: 251, level: 17 }
  marks.set(key(0, 0), newCell)
  marks.set(key(193, -1), patch)
  dirty.flush(bed)
  assert.equal(bed.pixels[mid * 4 + 1], 17)
  dirty.clear()
  assert.equal(dirty.size, 0)
  assert.ok(!dirty.has(mid))
  for (let i = 0; i < 193 ** 2; i++) dirty.add(i)
  assert.equal(dirty.size, 193 ** 2)
  dirty.clear()
  assert.equal(dirty.slot.some(Boolean), false)
}
