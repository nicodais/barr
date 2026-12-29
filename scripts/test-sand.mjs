import assert from 'node:assert/strict'
import { Scene, Vector3, PerspectiveCamera, Quaternion } from 'three/webgpu'
import { bedPhysics } from '../src/transport.js'
import { groundAt, spindrift } from '../src/spindrift.js'
import { mobileFraming } from '../src/framing.js'

const n = 193
const key = 32768 * 65536 + 32768
const bed = {
  time: 0,
  cx: 0,
  cz: 0,
  uniforms: { uContactSize: { value: n } },
  pixels: new Uint8Array(n * n * 4).fill(128),
  marks: new Map(),
  changed: new Set(),
  clear() {
    this.marks.clear()
  },
  stamp() {
    this.marks.set(key, { time: this.time, depth: 0.07 })
  },
  mesh: {
    visible: true,
    geometry: {
      attributes: { position: { array: new Float32Array(n * n * 3) } },
    },
  },
}
const settle = bedPhysics(bed)
bed.stamp({
  x: 0.42,
  z: 0,
  ux: 0,
  uz: 1,
  travel: 0.4,
  depth: 0.09,
  soft: 0.72,
  slide: 0,
  slip: 0.43,
  half: 0.21,
})
const initial = bed.marks.get(key).depth
bed.time = 0.18
settle(0.18)
const crest = bed.marks.get(key).depth
assert.ok(crest > initial && bed.changed.has((n * n - 1) / 2))
bed.time = 1.7
settle(0.1)
const tail = bed.marks.get(key).depth
assert.ok(tail < crest && tail > 0)
bed.clear()
assert.equal(bed.marks.size, 0)
bed.pixels[(96 * n + 97) * 4] = 255
assert.ok(Math.abs(groundAt(bed, 0.25, 0) - 0.12) < 0.00001)
assert.equal(groundAt(bed, 0, 0.25), 0)
assert.ok(groundAt(bed, 26, 0) < 0)
const g = {
  rig: { scene: new Scene() },
  terrain: {
    surface: bed,
    sand: {
      uStormLift: { value: 0 },
      uWind: { value: { x: 0.6, y: 0.8 } },
      uHeading: { value: { x: 0, y: 1 } },
    },
  },
  vehicle: {
    telemetry: { wheelsOnGround: 4, speed: 0, slipAngle: 0, forwardSpeed: 0 },
  },
  settings: { vehicle: { body: 'wagon' }, joystickPosition: 'right' },
  weather: { intensity: 0 },
  view: {},
  renderPos: new Vector3(),
  renderQuat: new Quaternion(),
  sunDir: new Vector3(0, 1, 0),
  photo: { active: false },
  chase: { camera: new PerspectiveCamera(52, 476 / 639, 0.3, 3000) },
  tier: 'low',
  visualContacts: [
    {},
    {},
    { contact: true, x: -0.8, contactX: -0.8, contactZ: 0, softness: 0.3 },
    { contact: true, x: 0.8, contactX: 0.8, contactZ: 0, softness: 0.6 },
  ],
}
const tick = spindrift(g)
const obj = g.rig.scene.getObjectByName('Wind and tyre transport')
const sim = (count, throttle) => {
  for (let j = 0; j < count; j++) {
    bed.time += 1 / 60
    tick(1 / 60, { throttle, brake: 0, handbrake: 0 }, 0)
    assert.ok(obj.geometry.drawRange.count <= 54 * 72)
  }
}
// Clear air on a level surface never starts blowing sand, even across
// multiple gust windows. A convex ridge admits occasional small streamers.
sim(60 * 93, 0)
assert.equal(obj.visible, false)
assert.equal(g.terrain.sand.uStormLift.value, 0)
const y = bed.mesh.geometry.attributes.position.array
for (let x = 0; x < n; x++)
  for (let z = 0; z < n; z++) {
    y[3 * (x * n + z) + 1] = 1.5 * Math.sin((0.6 * x + 0.8 * z) * 0.079)
  }
let blowing = 0,
  first = 0,
  moved = false
let previous
for (let i = 0; i < 120 * 60; i++) {
  sim(1, 0)
  if (obj.visible) {
    assert(obj.geometry.drawRange.count <= 2 * 72)
    if (previous && previous !== obj.geometry.attributes.position.array[0])
      moved = true
    previous = obj.geometry.attributes.position.array[0]
    blowing++
    if (!first) first = i
  }
}
assert(moved && first && blowing < 120 * 60 * 0.13)
console.log(
  'Clear weather on ridge, seconds with local wind in 120 seconds',
  blowing / 60,
)
g.weather.intensity = 0.82
sim(240, 0)
assert(g.terrain.sand.uStormLift.value > 0.4)
g.chase.reducedMotion = true
sim(60, 0)
assert(!obj.visible && g.terrain.sand.uStormLift.value < 0.14)
g.weather.intensity = 0
g.chase.reducedMotion = false
y.fill(0)
g.vehicle.telemetry.speed = 20
g.vehicle.telemetry.slipAngle = 0.43
sim(120, 1)
assert.ok(obj.geometry.drawRange.count > 18 * 72)
g.vehicle.telemetry.wheelsOnGround = 0
sim(90, 1)
assert.equal(obj.geometry.drawRange.count, 0)
g.renderPos.set(500, 0, 500)
bed.cx = bed.cz = 500
sim(90, 0)
for (const a of Object.values(obj.geometry.attributes))
  assert.ok(a.array.every(Number.isFinite))
console.log(
  'Wind advection, launch, airborne cutoff, relocation and settling passed',
  { initial, crest, tail },
)

globalThis.matchMedia = () => ({ matches: true })
const frame = mobileFraming(g)
const camera = g.chase.camera
g.renderPos.set(0, 0, 0)
for (const [w, h] of [
  [320, 483],
  [390, 844],
  [476, 639],
  [844, 390],
]) {
  camera.aspect = w / h
  for (const pitch of [0, 0.48, -0.48]) {
    camera.position.set(0, 3, -9)
    camera.lookAt(0, 0.3, 6)
    for (const roll of [0, 0.5, 0.9, -0.9]) {
      g.renderQuat
        .setFromAxisAngle(new Vector3(1, 0, 0), pitch)
        .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), roll))
      camera.updateProjectionMatrix()
      frame(1 / 60)
      for (let i = 0; i < 8; i++) {
        const a = new Vector3(
          i & 1 ? 1.14 : -1.14,
          i & 2 ? 1.24 : -1.06,
          i & 4 ? 2.59 : -2.59,
        )
          .applyQuaternion(g.renderQuat)
          .project(camera)
        assert.ok(Math.abs(a.x) < 0.9)
        assert.ok((1 - a.y) / 2 < (w < h ? 0.76 : 0.86))
      }
    }
  }
}
console.log(
  'Checked vehicle framing across 48 pitch, bank and viewport combinations.',
)
