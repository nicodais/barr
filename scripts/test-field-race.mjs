import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import { routes } from '../src/sprint.js'
import { readFileSync } from 'node:fs'
import { medalLines, carSample } from '../src/medal-lines.js'
import { readGrid, gridTyre, rivalCar } from '../src/rival-cars.js'
import { raceSand } from '../src/race-sand.js'
import { rivalShade } from '../src/rival-shade.js'
const raw = (key) =>
  Uint8Array.from(readFileSync('assets/field/' + key + '.mesh')).buffer
const camera = new T.PerspectiveCamera()
const g = {
  terrain: {
    chunks: new Map(),
    surface: {
      uniforms: { uContactSize: { value: 193 } },
      patchY: new Float32Array(625),
      pixels: new Uint8Array(193 * 193 * 4).fill(128),
      cx: 0,
      cz: 0,
    },
  },
  chase: { camera },
  sunDir: new T.Vector3(-0.55, 0.16, 0.76).normalize(),
  dust: {
    material: {
      uniforms: { uColor: { value: new T.Color(0.41, 0.32, 0.21) } },
    },
  },
  wakeLight: { terrain: () => 1 },
  groundAt: () => 0,
}
const group = new T.Group()
const document = globalThis.document
let sand, cars
try {
  const canvas = {
    getContext: () => ({
      fillRect() {},
      fillText() {},
      save() {},
      restore() {},
      translate() {},
      rotate() {},
      createImageData: (w, h) => ({ data: new Uint8Array(w * h * 4) }),
      putImageData() {},
    }),
  }
  globalThis.document = { createElement: () => canvas }
  const wheel = gridTyre()
  cars = readGrid(raw('grid')).map((spec, i) => rivalCar(spec, i, wheel))
  sand = raceSand(g, group)
} finally {
  if (document !== undefined) globalThis.document = document
  else delete globalThis.document
}
const mesh = group.children[0]
let max = 0
const samples = cars.map(carSample)
for (const night of [0, 1])
  for (const course of Object.values(routes)) {
    g.timeOfDay = { state: { night } }
    const lines = medalLines(raw('race-' + course.id), course)
    for (const t of [0, 0.7, 1.84, 3.41, 9.1, 42.3, 4.7, 3.21]) {
      const bed = g.terrain.surface
      const start = lines[0].sample(t, samples[0]).position
      bed.cx = Math.round(start.x)
      bed.cz = Math.round(start.z)
      bed.patchY.fill(start.y - 1.04)
      camera.position.copy(start)
      camera.position.z -= 9
      sand.begin()
      for (let k = 0; k < 3; k++) {
        const p = lines[k].sample(t, samples[k])
        cars[k].update(p, 1, night)
        const lamp = cars[k].root.children[0].material.emissiveMap.image.data
        assert.equal(!!lamp[8], !!night)
        assert.ok(lamp[20] >= 21)
        const axles = cars[k].root.children[1]
        assert.ok(axles.instanceMatrix.array.every(Number.isFinite))
        sand.build(lines[k], t, p, 1, k, 2)
      }
      sand.finish()
      const geo = mesh.geometry,
        n = geo.drawRange.count
      assert.ok(n >= 108 && n <= geo.index.count)
      max = Math.max(max, n)
      const last = Math.max(...geo.index.array.subarray(0, n))
      for (const attr of Object.values(geo.attributes)) {
        assert.ok(last < attr.count)
        assert.ok(
          attr.array
            .subarray(0, (last + 1) * attr.itemSize)
            .every(Number.isFinite),
        )
        assert.equal(attr.updateRanges.length, 1)
        assert.ok(attr.updateRanges[0].count > last * attr.itemSize)
      }
    }
  }
sand.begin()
sand.finish()
assert.equal(mesh.visible, false)
const stationary = carSample()
stationary.position.set(0, 1.07, 0)
function cast(sunY, sunZ) {
  g.sunDir.set(0, sunY, sunZ).normalize()
  const z = []
  const shade = rivalShade(
    g,
    () => 0,
    (x, y, v, u, vv, c, a) => {
      if (a > 0.1) z.push(v)
    },
    () => {},
  )
  shade(stationary, 1, 1, 10, 0)
  if (!z.length) return null
  return [Math.min(...z), Math.max(...z)]
}
const low = cast(0.15, 1),
  noon = cast(1, 0.1)
assert.ok(low[0] < -8 && low[1] < 3 && low[0] < noon[0] - 4)
assert.ok(cast(0.18, -1)[1] > 8)
assert.equal(cast(-0.18, 1), null)
g.timeOfDay.state.night = 0
console.log(
  'Race field · all routes, restart, scrub, low sun & noon, max ' +
    max / 3 +
    ' effects triangles',
)

// Optional JS-only benchmark for a tight pack. This excludes rasterisation.
// Test all three vehicles at close range, including full trail geometry.
if (process.argv.includes('--measure')) {
  const list = medalLines(raw('race-liwa'), routes.liwa)
  const buffer = new Float32Array(6000)
  const bed = g.terrain.surface
  const castTick = (i) => {
    const t = (i % 180) / 30
    const o = list[0].sample(t, samples[0])
    bed.cx = Math.round(o.position.x)
    bed.cz = Math.round(o.position.z)
    bed.patchY.fill(o.position.y - 1.04)
    camera.position.copy(o.position)
    camera.position.z -= 8
    sand.begin()
    for (let k = 0; k < 3; k++) {
      const p = list[k].sample(t, samples[k])
      sand.build(list[k], t, p, 1, k, 12)
      cars[k].update(p, 1, night)
      const lamp = cars[k].root.children[0].material.emissiveMap.image.data
      assert.equal(!!lamp[8], !!night)
      assert.ok(lamp[20] >= 21)
    }
    sand.finish()
  }
  for (let i = -500; i < buffer.length; i++) {
    const before = performance.now()
    castTick(Math.abs(i))
    if (i >= 0) buffer[i] = performance.now() - before
  }
  buffer.sort()
  for (let k of [0.25, 0.5, 0.9, 0.95, 0.99])
    console.log(k, buffer[Math.floor(k * buffer.length)].toFixed(4))
}
