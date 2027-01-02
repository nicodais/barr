import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync, gzipSync } from 'node:zlib'
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js'
import { HalfFloatType, LinearSRGBColorSpace } from 'three/webgpu'
import { readSky, conditionSky, skyPlate } from '../src/sky.js'
import { smallSky, animalMesh } from '../src/launch-assets.js'
import { compressed } from '../src/launch-stream.js'
import { launchStrip, heights } from '../src/approach.js'
import { prepareDrive } from '../src/drive-start.js'
import { lab } from './vehicle-lab.mjs'
import { instrument } from './lab-bed.mjs'
import {
  submitted,
  whileLoading,
  prepareSun,
  readyLayouts,
  primeBuffers,
} from '../src/grid-start.js'

{
  const reads = []
  const programs = [true, false, true].map((ready, index) => ({
    isReady: () => ready,
    getUniforms: () => reads.push(index),
  }))
  // The pre-existing program and the one still linking must stay untouched.
  readyLayouts({ info: { programs } }, 1)
  assert.deepEqual(reads, [2])
}

for (const fail of [true, false]) {
  const mesh = (visible, count) => ({
    visible,
    frustumCulled: count > 0,
    geometry: { drawRange: { start: 3, count } },
  })
  const effects = [mesh(false, Infinity), mesh(false, 0), mesh(true, 12)]
  const saved = structuredClone(effects)
  let calls = 0
  function render() {
    calls++
    for (const m of effects.slice(0, 2)) {
      assert.equal(m.visible, true)
      assert.equal(m.frustumCulled, false)
      assert.equal(m.geometry.drawRange.count, 0)
    }
    assert.deepEqual(effects[2], saved[2])
    if (fail) throw Error('Lost context')
  }
  if (fail) assert.throws(() => primeBuffers(effects, render), /Lost context/)
  else primeBuffers(effects, render)
  assert.equal(calls, 1)
  assert.deepEqual(effects, saved)
}

// Stop when all the required tiles are ready, the time allowance
// expires or the per-stage batch cap is reached, whichever comes first.
for (const [delay, batches, expected] of [
  [1, 2, 2],
  [6, 6, 2],
  [1, 9, 3],
  [23, 6, 1],
]) {
  let work = 0
  const terrain = { distant: { primeLight: () => ++work < batches } }
  prepareSun(terrain, { now: () => work * delay })
  assert.equal(work, expected)
}

// Even if a controller fails, the short-lived physics pad must be
// released. The selected vehicle must experience exactly the same launch.
{
  const make = await lab()
  const reference = make({ attach: instrument })
  const subject = make({ attach: instrument })
  const { sim, car, world } = subject
  const original = world.takeSnapshot()
  let freed = 0
  class Pad extends sim.World {
    free() {
      super.free()
      freed++
    }
  }
  const physics = { ...sim, World: Pad }
  assert.equal(prepareDrive(physics, car.constructor), 4)
  assert.throws(
    () =>
      prepareDrive(
        physics,
        class {
          constructor() {
            throw Error('Controller failure')
          }
        },
      ),
    /Controller failure/,
  )
  assert.equal(freed, 2)
  assert.deepEqual(world.takeSnapshot(), original)
  for (let i = 0; i < 90; i++) {
    const steer = i > 30 ? 0.45 : 0
    assert.deepEqual(subject.step(1, steer), reference.step(1, steer))
  }
  reference.destroy()
  subject.destroy()
}

const file = (path) => readFileSync('dist/' + path)
const packed = (id) => file('launch/' + id + '.bin')
const base = readFileSync('base/game.js', 'utf8')
const wasm = Buffer.from(
  base.match(/py\.toByteArray\("(AGFzb[A-Za-z0-9+/=]+)"\)/)[1],
  'base64',
)
assert.deepEqual(file('launch/drive.wasm'), wasm)
assert.deepEqual(gunzipSync(packed('drive')), wasm)
assert(!file('game.js').includes('AGFzbQEAAA'))
assert(file('game.js').length + packed('drive').length < 3700000)
const image = new HDRLoader().parse(
  Uint8Array.from(file('textures/aarfontein_pan_1k.hdr')).buffer,
)
readSky({ image, type: image.type })
conditionSky(image, true)
const reference = skyPlate.image.data.slice()
skyPlate.image.data.fill(0)
const original = globalThis.window,
  request = globalThis.fetch
try {
  globalThis.window = { shamalAsset: (p) => p }
  globalThis.fetch = async (p) => new Response(file(p.slice(1)))
  for (const id of ['camel', 'gazelle']) {
    assert.deepEqual(
      Buffer.from(await animalMesh(id)),
      file('models/' + id + '.mesh'),
    )
  }
  const sky = await smallSky(skyPlate)
  assert(
    sky.flipY &&
      sky.type === HalfFloatType &&
      sky.colorSpace === LinearSRGBColorSpace,
  )
  assert.deepEqual(sky.image.data, image.data)
  assert.deepEqual(skyPlate.image.data, reference)
  sky.dispose()
  for (const data of [
    gzipSync(Buffer.alloc(32)),
    gzipSync(Buffer.alloc(34)),
    Buffer.from([1, 2, 3]),
  ]) {
    globalThis.fetch = async () => new Response(data)
    assert.equal(await compressed('broken', 33), null)
  }
  const requests = []
  globalThis.fetch = async (p) => {
    requests.push(p)
    return p.startsWith('/launch/')
      ? new Response('', { status: 404 })
      : new Response(file(p.slice(1)))
  }
  assert.deepEqual(
    Buffer.from(await animalMesh('camel')),
    file('models/camel.mesh'),
  )
  window.shamalLoad = () => {}
  assert.equal(await smallSky(skyPlate), null)
  await animalMesh('gazelle')
  assert.deepEqual(requests, [
    '/launch/camel.bin',
    '/models/camel.mesh',
    '/models/gazelle.mesh',
  ])
} finally {
  globalThis.fetch = request
  if (original === undefined) delete globalThis.window
  else globalThis.window = original
}
let polls = 0,
  removed = false
const fence = {}
await submitted({
  getContext: () => ({
    fenceSync: () => fence,
    flush() {},
    isContextLost: () => false,
    TIMEOUT_EXPIRED: 1,
    clientWaitSync: (f, flags, timeout) => {
      assert.equal(f, fence)
      assert.equal(flags + timeout, 0)
      return ++polls < 2 ? 1 : 0
    },
    deleteSync: (f) => {
      removed = f === fence
    },
  }),
})
assert(removed && polls === 2)
console.log(
  'Verified physics, animals and compact sky byte for byte, fallback asset paths and nonblocking GPU fence.',
)

// Settled GPU submissions incur no extra launch frame. No work may
// escape into the drive, including after a rejected fence.
{
  let calls = 0,
    finish
  const g = {
    terrain: {
      distant: {
        loading: true,
        prefill: () => {
          calls++
          finish()
        },
      },
    },
  }
  await whileLoading(g, Promise.resolve())
  assert.equal(calls, 0)
  await whileLoading(
    g,
    new Promise((done) => {
      finish = done
    }),
  )
  await assert.rejects(whileLoading(g, Promise.reject(Error('test fence'))))
  await new Promise((done) => setTimeout(done, 12))
  assert.equal(calls, 1)
}

// A short compile or an immediate turn must not expose a partial grid.
{
  const terrain = { chunks: new Map() }
  for (let cx = -3; cx <= 2; cx++)
    for (let cz = -2; cz <= 2; cz++)
      terrain.chunks.set(cx + ',' + cz, { cx, cz })
  const size = terrain.chunks.size
  const ground = (x, z) => Math.sin(x) + z
  const point = { x: -125, z: 60 }
  const west = { x: -1, z: 0 }
  const survey = launchStrip(terrain, point, west, ground, { now: () => 0 })
  assert.equal(launchStrip(terrain, point, { x: 0, z: 1 }, ground), undefined)
  await whileLoading({ terrain }, Promise.resolve(), true, survey)
  const tile = terrain.chunks.get('-3,-1')
  assert.equal(tile.progress, undefined)
  assert(survey())
  assert.equal(tile.progress, 64)
  assert(!tile.heights)
  assert.deepEqual(heights(tile, ground), heights({ cx: -3, cz: -1 }, ground))
  while (survey()) {}
  const completed = () => [...terrain.chunks.values()].filter((v) => v.heights)
  assert.equal(completed().length, 3)
  assert.equal(launchStrip(terrain, point, west, ground), undefined)
  const diagonal = launchStrip(
    terrain,
    { x: 1, z: 127 },
    { x: -0.7, z: 0.7 },
    ground,
  )
  let slices = 0,
    finish
  const fence = new Promise((done) => {
    finish = done
  })
  await whileLoading({ terrain }, fence, true, () => {
    slices++
    if (!diagonal()) finish()
    return true
  })
  const stopped = slices
  await new Promise((done) => setTimeout(done, 12))
  assert.equal(slices, stopped)
  assert.equal(terrain.chunks.size, size)
  assert.equal(completed().length, 10)
  for (const { cx, cz, heights: data } of completed())
    assert.deepEqual(data, heights({ cx, cz }, ground))
}

// Outstanding GPU work may absorb queued visual jobs on mobile. Check
// ordering and cancellation without a simulation or a running frame loop.
{
  const jobs = []
  let finish
  const gpu = new Promise((done) => {
    finish = done
  })
  const terrain = {
    pending: [1, 2],
    buildNext() {
      this.pending.pop()
      jobs.push('tile')
    },
    updateStats() {
      jobs.push('stats')
    },
    distant: {
      loading: true,
      prefill() {
        this.loading = false
        jobs.push('horizon')
      },
    },
  }
  const scatter = {
    queue: [1, 2],
    update(x, z) {
      jobs.push([x, z])
      this.queue.pop()
      finish()
    },
  }
  await whileLoading(
    { terrain, scatter, renderPos: { x: -12, z: 4 } },
    gpu,
    true,
  )
  await new Promise((done) => setTimeout(done, 15))
  assert.deepEqual(jobs, [
    'tile',
    'stats',
    'tile',
    'stats',
    'horizon',
    [-12, 4],
  ])
  assert.equal(scatter.queue.length, 1)
}

// Asset waits must forward the loaded assets, even when a tile is built
// before the asset promise resolves.
{
  const material = {}
  let done
  const request = new Promise((resolve) => {
    done = resolve
  })
  let stats = 0
  const terrain = {
    pending: [1],
    buildNext() {
      this.pending.shift()
      done(material)
    },
    updateStats() {
      stats++
    },
  }
  const ready = await whileLoading({ terrain }, request, true)
  assert.equal(ready, material)
  assert.equal(stats, 1)
}
