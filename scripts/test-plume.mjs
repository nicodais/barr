import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { Vector3, Vector4 } from 'three/webgpu'
import { plumeMap, transmission } from '../src/plume.js'
import { glsl } from '../src/glsl.js'

const n = 96,
  bytes = new Uint8Array(n * n * 4)
const h = new Vector4(1 / 6.38, 0, 0, 1),
  v = new Vector4(0, 1 / 6.38, 0, 1)
const g = { renderPos: new Vector3(), sunDir: new Vector3(0, 0, 1) }
const plume = plumeMap(g, n, bytes, h, v)
function parcels(values) {
  return {
    activeLimit: values.length,
    positions: Float32Array.from(values.flatMap((a) => a.slice(0, 3))),
    sizes: Float32Array.from(values, (a) => a[3]),
    alphas: Float32Array.from(values, (a) => a[4]),
    geometry: {
      attributes: { aDense: { array: Float32Array.from(values, (a) => a[5]) } },
    },
  }
}
for (let i = 0; i < n * n; i++) bytes[i * 4] = i % 256
const ink = () => bytes.reduce((s, v, i) => s + (i % 4 === 1 ? v : 0), 0)
assert.equal(plume.update(), false)
g.sunDir.y = 0.2
g.dust = parcels([[0, 0, 0, 3, 0.4, 1]])
assert.equal(plume.update(), true)
const thin = ink()
assert.ok(thin > 0)
assert.equal(plume.light(0, 0, 4), 1)
const under = plume.light(0, 0, -4)
assert.ok(under < 0.94 && under > 0.75)
assert.ok(plume.light(0, 0, 0) > under)
assert.equal(plume.light(4, 0, -3), 1)
for (let i = -9; i < 10; i++)
  assert.ok(plume.light(0, 0, i * 0.2) <= plume.light(0, 0, (i + 1) * 0.2))
g.dust = parcels(Array.from({ length: 8 }, () => [0, 0, 0, 3, 0.4, 1]))
plume.update()
assert.ok(ink() > thin * 2 && ink() < thin * 8)
assert.ok(plume.light(0, 0, -4) < under)
g.highlights = { active: true }
plume.update()
assert.equal(ink(), 0)
plume.replay = parcels([[0, 0, 0, 3, 0.4, 1]])
plume.update()
assert.equal(ink(), thin)
g.highlights.active = false
g.timeOfDay = { state: { night: 0.725 } }
assert.equal(plume.update(), true)
assert.equal(ink(), 0)
g.timeOfDay.state.night = 0
assert.equal(plume.update(), true)
assert.ok(ink() > 0)
g.sunDir.y = -0.1
assert.equal(plume.update(), true)
assert.equal(plume.update(), false)
assert.equal(ink(), 0)
g.sunDir.y = 0.15
g.dust = parcels([
  [-56, 0, 0, 3, 0.4, 1],
  [0, 0, 60, 3, 0.4, 0.8],
])
plume.update()
assert.equal(ink(), 0)
for (let i = 0; i < n * n; i++) assert.equal(bytes[i * 4], i % 256)
assert.ok(!/let |fn |vec\df/.test(glsl(transmission, [])))
console.log(
  'Cloud shadow · depth, extinction, replay isolation, edge clamp, night, channel isolation',
)
if (process.argv[2]) {
  g.dust = parcels(JSON.parse(readFileSync(process.argv[2])))
  const times = [],
    repeat = 1600
  for (let i = 0; i < repeat; i++) {
    const a = (i * 6.28) / repeat,
      x = Math.cos(a),
      z = Math.sin(a)
    g.sunDir.set(x, 0.128, z).normalize()
    h.set(z / 6.38, 0, -x / 6.38, 1)
    v.set((-x * 0.127) / 6.38, 0.992 / 6.38, (-z * 0.127) / 6.38, 1)
    const start = performance.now()
    plume.update()
    const { positions: p, activeLimit: l } = g.dust
    for (let i = 0; i < l; i++)
      plume.light(p[3 * i], p[3 * i + 1], p[3 * i + 2])
    if (i >= 200) times.push(performance.now() - start)
  }
  times.sort((a, b) => a - b)
  console.log(
    'Optical map plus dust lookup in ms for',
    g.dust.activeLimit,
    'puffs',
  )
  for (let p of [0.1, 0.5, 0.9, 0.99])
    console.log(p, times[Math.floor(p * times.length)].toFixed(4))
}
