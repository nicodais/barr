import { groundAt as parcelFloor } from '../src/spindrift.js'
import { fitPatch, compactGrid, samplePatch } from '../src/patch.js'
import { patchGrid } from '../src/treads.js'
import { BufferAttribute } from 'three/webgpu'
import assert from 'node:assert/strict'
const source = (n) =>
  Float32Array.from(
    { length: n },
    (_, i) => Math.sin(0.64 * i) + Math.cos(i * 1.58),
  )
const y = source(625),
  rgb = source(1875),
  normal = source(1875).reverse()
const span = 193 * 193 * 3
const allocate = () =>
  Array.from(
    { length: 3 },
    () => new BufferAttribute(new Float32Array(span), 3),
  )
const expect = allocate(),
  actual = allocate(),
  out = actual.map((a) => a.array)
function original(cx, cz) {
  const [pos, color, shade] = expect
  for (let i = 0; i < 193; i++)
    for (let j = 0; j < 193; j++) {
      const a = patchGrid[i],
        b = patchGrid[j]
      const x = Math.min(23, Math.floor(a)),
        z = Math.min(23, Math.floor(b))
      const u = a - x,
        v = b - z
      const h = x * 25 + z,
        m = u > v ? h + 25 : h + 1,
        p = h + 26
      const l = 1 - Math.max(u, v),
        k = Math.abs(u - v),
        t = Math.min(u, v),
        o = i * 193 + j
      pos.setXYZ(
        o,
        cx - 24 + a * 2,
        y[h] * l + y[m] * k + y[p] * t,
        cz - 24 + b * 2,
      )
      for (let d = 0; d < 3; d++) {
        color.array[o * 3 + d] =
          rgb[h * 3 + d] * l + rgb[m * 3 + d] * k + rgb[p * 3 + d] * t
        shade.array[o * 3 + d] =
          normal[h * 3 + d] * l + normal[m * 3 + d] * k + normal[p * 3 + d] * t
      }
    }
}
const run = (cx, cz) => fitPatch(cx, cz, y, rgb, normal, ...out)
for (const [x, z] of [
  [0, 0],
  [-56, 752],
  [1008, -96],
]) {
  original(x, z)
  run(x, z)
  for (let i = 0; i < 3; i++) assert.deepEqual(actual[i].array, expect[i].array)
}
console.log('Verified every patch vertex, normal and colour at three origins.')
if (process.argv.includes('--time')) {
  function measure(fn) {
    const t = process.cpuUsage()
    for (let i = 0; i < 15; i++) fn(8, -8)
    return process.cpuUsage(t).user / 15000
  }
  const a = [],
    b = []
  const median = (xs) => xs.sort((x, y) => x - y)[Math.floor(xs.length / 2)]
  for (let i = 0; i < 26; i++) {
    const first = measure(i % 2 ? run : original)
    const second = measure(i % 2 ? original : run)
    if (i > 2) {
      a.push(i % 2 ? second : first)
      b.push(i % 2 ? first : second)
    }
  }
  console.log('median user CPU ms per patch', median(a), median(b))
  console.log('original', a.map((x) => x.toFixed(2)).join(' '))
  console.log('table', b.map((x) => x.toFixed(2)).join(' '))
}

// Regression: the spray used to query the render vertex at uniform grid
// index x*4. A point 4 m up an incline consequently sampled 2 m instead.
{
  const pixels = new Uint8Array(193 * 193 * 4).fill(128)
  const bed = {
    cx: 8,
    cz: -40,
    patchY: y,
    pixels,
    uniforms: { uContactSize: { value: 193 } },
  }
  fitPatch(bed.cx, bed.cz, y, rgb, normal, ...out)
  for (let i = 0; i < 192; i += 3)
    for (let j = 0; j < 192; j += 5) {
      const k = (i * 193 + j) * 3
      const h = parcelFloor(bed, out[0][k], out[0][k + 2])
      assert.ok(Math.abs(h - out[0][k + 1]) < 0.00001)
    }
}
// Compare streamed strips with a full independent resample, including
// reverse, mixed axes, region clears and negative world positions.
{
  const bed = { cx: Infinity, cz: Infinity }
  let reads = 0
  const h = (x, z) =>
    7.16 * Math.sin(z * 0.275 + x * 0.123) -
    4.15 * Math.cos(z * 0.33 - x * 0.09)
  function colour(rgb, k, x, z) {
    reads++
    rgb[k * 3] = h(z, x)
    rgb[k * 3 + 1] = x
    rgb[k * 3 + 2] = z
  }
  for (const [cx, cz] of [
    [0, 0],
    [8, 0],
    [8, 8],
    [0, 0],
    [16, -8],
    [8, -8],
    [-8, -8],
    [-8, -16],
    [192, 104],
  ]) {
    const dx = Math.abs(bed.cx - cx) * 0.5,
      dz = Math.abs(bed.cz - cz) * 0.5
    reads = 0
    samplePatch(bed, cx, cz, h, colour)
    assert.equal(reads, 625 - Math.max(0, 25 - dx) * Math.max(0, 25 - dz))
    const other = { cx: Infinity, cz: Infinity }
    samplePatch(other, cx, cz, h, colour)
    for (const key of ['patchRGB', 'patchN', 'patchY']) {
      const got = bed[key],
        expected = other[key]
      for (let i = 0; i < got.length; i++)
        assert.ok(got[i] === expected[i], key + ' seam ' + i)
    }
  }
  const cells = compactGrid.length
  const a = Array.from({ length: 3 }, () => new Float32Array(cells * cells * 3))
  fitPatch(0, 0, y, rgb, normal, ...a)
  run(0, 0)
  for (let i = 0; i < cells; i++)
    for (let j = 0; j < cells; j++) {
      const x = patchGrid.indexOf(compactGrid[i]),
        z = patchGrid.indexOf(compactGrid[j])
      assert.ok(x >= 0 && z >= 0)
      const k = 3 * (i * cells + j),
        l = 3 * (x * 193 + z)
      for (let c = 0; c < 3; c++)
        for (let d = 0; d < 3; d++) assert.equal(a[c][k + d], out[c][l + d])
    }
  console.log(
    'Mobile terrain and incremental height, light and colour samples match',
  )
}
{
  const { heights, pigments, approach } = await import('../src/approach.js')
  const ground = (x, z) => x - z * 0.52,
    colour = (a, k, x, z) => {
      a[k * 3] = x
      a[k * 3 + 1] = z
      a[k * 3 + 2] = x * z
    }
  const tile = { cx: -2, cz: 1 }
  assert.equal(heights(tile, ground, 3), undefined)
  assert.equal(tile.heights, undefined)
  const h = heights(tile, ground)
  for (let i = 0; i < 65; i++)
    for (let j = 0; j < 65; j++) {
      const x = tile.cx * 128 + i * 2,
        z = tile.cz * 128 + j * 2
      assert.equal(h[i * 65 + j], Math.fround(ground(x, z)))
    }
  let calls = 0
  const clock = { now: () => calls++ }
  const t = { cx: 2, cz: 0 }
  const terrain = {
    chunks: new Set([t]),
    profile: { lodDistances: [120] },
    pending: [],
  }
  approach(terrain, 0, 0, ground, colour, clock)
  assert.equal(t.survey, undefined)
  approach(terrain, 120, 0, ground, colour, clock)
  assert.ok(t.progress > 0 && t.progress <= 2)
  assert.equal(t.heights, undefined)
  for (let i = 0; i < 100; i++) approach(terrain, 132, 0, ground, colour, clock)
  assert.ok(t.heights && !t.tint)
  for (let i = 0; i < 70; i++) approach(terrain, 178, 2, ground, colour, clock)
  assert.ok(t.heights && t.tint)
  const ref = { cx: 2, cz: 0 }
  assert.deepEqual(t.heights, heights(ref, ground))
  assert.deepEqual(t.tint, pigments(ref, colour))
}
{
  const { sampleTile, heights, pigments } = await import('../src/approach.js')
  const ground = (x, z) => (x + z * 3.25) / 7
  function paint(a, k, x, z) {
    a[k * 3] = x
    a[k * 3 + 1] = z
    a[k * 3 + 2] = ground(x, z)
    if (a.fines) {
      a.fines[k * 2] = (x + z) & 255
      a.fines[k * 2 + 1] = (2 * x - z) & 255
    }
  }
  // Cover the shared empty horizon tile, partially prepared mobile tiles,
  // the physics-only and pigment-only paths, and a cached full survey.
  for (const steps of [8, 16, 32, 64]) {
    for (const state of ['empty', 'pending', 'height', 'tint', 'both']) {
      const tile = state === 'empty' && steps < 64 ? {} : { cx: -3, cz: 2 }
      if (state === 'pending') heights(tile, ground, 4)
      if (state === 'height' || state === 'both') heights(tile, ground)
      if (state === 'tint' || state === 'both') pigments(tile, paint)
      const n = (steps + 1) ** 2
      const out = new Float32Array(n)
      const ink = new Float32Array(3 * n + 6).fill(-1)
      const expected = ink.slice()
      if (steps >= 16) expected.fines = new Uint8Array(2 * n)
      let pairs = 0
      function both(a, k, x, z) {
        pairs++
        paint(a, k, x, z)
        return ground(x, z)
      }
      sampleTile(tile, steps, -384, 256, out, ink, ground, paint, both)
      const cold = state === 'empty' || state === 'pending'
      assert.equal(pairs, cold && steps < 64 ? n : 0)
      for (let i = 0; i < n; i++) {
        const x = -384 + (128 / steps) * Math.floor(i / (steps + 1))
        const z = 256 + (128 / steps) * (i % (steps + 1))
        assert.equal(out[i], Math.fround(ground(x, z)))
        paint(expected, i, x, z)
      }
      assert.deepEqual(ink, expected)
      if (steps === 64) {
        assert.deepEqual(tile.heights, out)
        out.fill(0)
        assert.notDeepEqual(tile.heights, out)
      } else if (cold) {
        assert.equal(tile.heights, undefined)
        assert.equal(tile.tint, undefined)
      }
    }
  }
  // Promote and demote one actual resident tile. Mutating the stitched
  // buffers must never change its raw survey or subsequent colliders.
  const cached = { cx: -3, cz: 2 }
  for (const steps of [16, 16, 32, 16, 8, 32, 64, 16]) {
    let probes = 0
    function visit(tile) {
      const count = (steps + 1) ** 2
      const y = new Float32Array(count),
        ink = new Float32Array(3 * count)
      sampleTile(
        tile,
        steps,
        -384,
        256,
        y,
        ink,
        ground,
        paint,
        (a, k, x, z) => {
          if (tile === cached) probes++
          paint(a, k, x, z)
          return ground(x, z)
        },
      )
      return { y, ink }
    }
    const had = cached.coarse?.steps || 0
    const data = visit(cached)
    assert.deepEqual(data, visit({ cx: -3, cz: 2 }))
    if (had >= steps) assert.equal(probes, 0)
    if (had === 16 && steps === 32) assert.equal(probes, 33 ** 2 - 17 ** 2)
    if (steps === 64) assert.equal(cached.coarse, null)
    data.y.fill(-500)
    data.ink.fill(-1)
  }
}
