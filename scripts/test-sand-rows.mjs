import assert from 'node:assert/strict'
import { DataTexture } from 'three/webgpu'
import { sandRows, stageDrivingMaps } from '../src/sand-rows.js'
import { treadLayer } from '../src/treads.js'
import { patchCenter } from '../src/patch.js'
import { contactTexel, DirtyTexels } from '../src/stream.js'

// Keep the opening pass, unchanged maps and WebGPU untouched. A replaced
// renderer cache (context restoration) must see every current version.
{
  const calls = []
  const scene = {
    onBeforeRender(renderer, current) {
      assert.equal(current, this)
      calls.push('before')
    },
  }
  const [texture, map, glass, shade] = ['bed', 'tread', 'glass', 'shade'].map(
    (name) => ({ name, version: 1 }),
  )
  const game = {
    rig: { scene },
    glass: { map: glass },
    terrain: {
      surface: { texture, tread: { map } },
      sand: { uBodyMap: { value: shade } },
    },
  }
  const renderer = {
    isWebGLRenderer: true,
    properties: new Map(),
    initTexture(t) {
      this.properties.get(t).__version = t.version
      calls.push(t.name)
    },
  }
  function reset() {
    for (const t of [texture, map, glass, shade]) renderer.properties.set(t, {})
  }
  reset()
  stageDrivingMaps(game)
  scene.onBeforeRender(renderer, scene)
  game.running = true
  scene.onBeforeRender({ isWebGPURenderer: true }, scene)
  assert.deepEqual(calls.splice(0), ['before', 'before'])
  const all = ['before', 'bed', 'tread', 'glass', 'shade']
  scene.onBeforeRender(renderer, scene)
  assert.deepEqual(calls.splice(0), all)
  scene.onBeforeRender(renderer, scene)
  map.version++
  scene.onBeforeRender(renderer, scene)
  assert.deepEqual(calls.splice(0), ['before', 'before', 'tread'])
  reset()
  scene.onBeforeRender(renderer, scene)
  assert.deepEqual(calls, all)
}

// Fossil Rock starts on an eight-metre rounding boundary. The first
// millimetres of travel should not replace a complete patch.
for (const sign of [-1, 1]) {
  const spawn = sign * 260
  assert.equal(patchCenter(spawn, Infinity), spawn)
  for (const d of [0.004, -0.004, 4.24, -4.24])
    assert.equal(patchCenter(spawn + d, spawn), spawn)
  assert.equal(patchCenter(spawn + 4.26, spawn), spawn + 8)
  assert.equal(patchCenter(spawn + 3.9, spawn + 8), spawn + 8)
  assert.equal(patchCenter(spawn - 4.26, spawn), spawn - 8)
  assert.equal(patchCenter(2.84, spawn), 2)
}
let center = Infinity
for (let i = 0; i < 10000; i++) {
  const x = 420 * Math.sin(i * 0.013) + (i % 47 === 0 ? 120 : 0)
  center = patchCenter(x, center)
  assert(center % 2 === 0 && Math.abs(center - x) <= 4.25)
}

// Reconstruct both RGBA images from exactly the submitted byte ranges,
// including suspension updates and the bow wave between simulation ticks.
for (const gpu of [false, true]) {
  const tread = treadLayer({}, true)
  const reference = treadLayer({}, true)
  const n = 193
  const data = new Uint8Array(n * n * 4)
  const coarse = new DataTexture(data, n, n)
  const bed = {
    texture: coarse,
    cx: 0,
    cz: 0,
    changed: new DirtyTexels(n),
    marks: new Map(),
    writePixel(k) {
      contactTexel(data, n, k, -0.08, 0.92)
    },
  }
  let target = {}
  let bytes = 0,
    full = 0,
    calls = 0
  const output = new Map(
    [tread.map, coarse].map((m) => [m, m.image.data.slice()]),
  )
  let copy, width
  function write(y, w, h, view) {
    assert.equal(w, width)
    assert.equal(view.byteLength, w * h * 4)
    assert(h > 0 && y >= 0 && y + h <= width)
    copy.set(view, y * w * 4)
    bytes += view.byteLength
    calls++
  }
  const gl = {
    texSubImage2D(t, l, x, y, w, h, f, k, view) {
      assert.equal(x, 0)
      write(y, w, h, view)
    },
  }
  const backend = {
    get() {
      return { texture: target }
    },
    device: {
      queue: {
        writeTexture(dest, view, layout, size) {
          assert.equal(dest.texture, target)
          assert.equal(layout.bytesPerRow, width * 4)
          assert.equal(dest.origin.x, 0)
          write(dest.origin.y, size.width, size.height, view)
        },
      },
    },
    updateTexture(map, options) {
      copy.set(options.image.data)
      full++
    },
  }
  sandRows({ isWebGPURenderer: gpu, backend }, bed, tread)
  function upload(map, expectFull = false) {
    copy = output.get(map)
    width = map.image.width
    const old = full,
      before = calls
    if (gpu) backend.updateTexture(map, { image: map.image })
    else if (!map.sandRows.webgl(target, map.image, {}, gl, 0, 0)) {
      copy.set(map.image.data)
      full++
    }
    assert(calls - before <= 4)
    if (expectFull) assert.equal(full, old + 1)
    assert(
      copy.every((v, i) => v === map.image.data[i]),
      'Unsent changed texel',
    )
  }
  const g = {
    forward: { x: 0.6, z: 0.8 },
    settings: { vehicle: { body: 'wagon' } },
    vehicle: {
      soil: {
        wheels: Array.from({ length: 4 }, () => ({
          press: 1.1,
          bank: 1,
          cut: 0.1,
          side: -4,
          shear: 0.9,
        })),
      },
    },
    visualContacts: Array.from({ length: 4 }, () => ({
      contact: true,
      steer: 0,
      spin: 1,
    })),
  }
  upload(tread.map, true)
  upload(coarse, true)
  for (let i = 0; i < 154; i++) {
    const x = Math.sin(i * 0.06) * 18,
      z = 0.44 * i - 20
    for (const [j, c] of g.visualContacts.entries()) {
      c.contactX = x + (j % 2 ? 0.94 : -0.94)
      c.contactZ = z + (j < 2 ? 1.33 : -1.33)
      c.contact = i % 13 < 10
    }
    for (const t of [tread, reference]) {
      t.center(x, z, i / 30)
      t.sweep(
        {
          x,
          z,
          ux: 0.6,
          uz: 0.8,
          travel: 0.86,
          half: 0.22,
          depth: 0.107,
          slip: 0.7,
          roll: 1.2,
          slide: 1,
          bank: 0.9,
          phase: i,
          soft: 0.71,
          body: 'wagon',
        },
        i / 30,
      )
      t.finish()
      t.dress(g)
    }
    bed.changed.add((i * 31) % (n * n))
    bed.changed.add(i % 2 ? 0 : n * n - 1)
    bed.changed.flush(bed)
    coarse.sandRows.stage()
    coarse.needsUpdate = true
    bed.changed.clear()
    if (i % 11 === 0) continue
    assert.deepEqual(tread.map.image.data, reference.map.image.data)
    upload(tread.map)
    upload(coarse)
  }
  // A reset, a new GPU object, a replay buffer or a direct write between
  // marked updates must force the initial complete upload again.
  tread.reset()
  tread.finish()
  upload(tread.map, true)
  target = {}
  upload(coarse, true)
  const saved = coarse.image.data
  coarse.image.data = data.slice().fill(87)
  coarse.needsUpdate = true
  upload(coarse, true)
  coarse.image.data = saved
  coarse.needsUpdate = true
  coarse.sandRows.stage()
  coarse.needsUpdate = true
  upload(coarse, true)
  assert(calls > 170 && bytes < 26000000 && full < 55)
  console.log(
    gpu ? 'WebGPU' : 'WebGL',
    'sand rows',
    calls,
    'partial writes',
    bytes,
    'bytes',
    full,
    'full updates',
  )
}
