import assert from 'node:assert/strict'
import { Vector3 } from 'three/webgpu'
import { wakeLight, wakeGL } from '../src/wake-light.js'
import { skyline } from '../src/daylight.js'
const n = 64,
  h = new Float32Array(n * n),
  shade = new Uint8Array(n * n),
  roof = new Float32Array(n * n)
const u = {},
  sun = new Vector3(1, 0.25, 0).normalize()
const g = { terrain: { sand: u }, sunDir: sun, renderPos: new Vector3(0, 1, 0) }
const light = wakeLight(g)
for (let j = 0; j < n; j++) h[40 + n * j] = 4
skyline(h, shade, sun, n, 1, null, roof)
light.bind(roof, n, 1, { x: 0, y: 0 })
assert.equal(light.terrain(34.5, 0.02, 32.5), 0)
assert.equal(light.terrain(34.5, 3.55, 32.5), 1)
assert.equal(light.terrain(42.5, 0.12, 32.5), 1)
assert.equal(light.terrain(20.5, 0.12, 32.5), 1)
assert.equal(light.terrain(-10, 1, 32.5), 1)
let prev = 0
for (let i = 0; i < 50; i++) {
  const value = light.terrain(34.5, i * 0.1, 32.5, 0.35)
  assert.ok(value >= prev && value <= 1)
  prev = value
}
sun.y = -0.11
skyline(h, shade, sun, n, 1, null, roof)
assert.equal(light.terrain(34.5, 0, 32.5), 1)

sun.set(0, 0, 1)
light.body = true
u.uCastU = { value: new Vector3(0.16, 0, 0) }
u.uCastV = { value: new Vector3(0, 0.16, 0) }
const data = new Uint8Array(n * n)
for (let i = 20; i < 46; i++) data.fill(255, n * i + 20, n * i + 46)
u.uBodyMap = { value: { image: { width: n, data } } }
assert.ok(light.at(0, 1, -4, 0.34) < 0.1)
assert.equal(light.at(0, 1, 4, 0.34), 1)
assert.equal(light.at(3, 1, -4, 0.34), 1)
assert.equal(light.at(0, 4, -4, 0.34), 1)
const edge = light.at(1.32, 1, -4, 2)
assert.ok(edge > 0.15 && edge < 0.92)
light.body = false
assert.equal(light.at(0, 1, -4, 0.34), 1)
assert.ok(!/let |fn |vec\df/.test(wakeGL))
console.log(
  'Verified illumination through the ridge penumbra and both sides of the cab.',
)
u.uBrakeOrigin = { value: { x: 0, y: 1, z: -2, w: 0.194 } }
u.uBrakeBack = { value: { x: 0, y: 0, z: -1 } }
u.uBrakeSide = { value: { x: 1, y: 0, z: 0, w: 0.83 } }
const near = light.tail(0.83, 1, -2.6, 0.32)
assert.ok(near > 0.115 && near < 0.28)
assert.equal(light.tail(-0.83, 1, -2.6, 0.32), near)
assert.equal(light.tail(0.83, 1, -1, 0.32), 0)
assert.ok(light.tail(0.83, 1, -4.4, 0.33) < near * 0.3)
u.uBrakeOrigin.value.w = 0.06
assert.ok(light.tail(0.83, 1, -2.6, 0.32) < near * 0.38)
u.uBrakeOrigin.value.w = 0
assert.equal(light.tail(0.83, 1, -2.6, 0.32), 0)
console.log(
  'Brake illumination falls off behind each lamp and vanishes in front.',
)
