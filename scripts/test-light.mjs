import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import { distantOutcrop } from '../src/geology.js'
import { windNoise, sandLight } from '../src/sand-light.js'
import { readSky, skyPlate, conditionSky } from '../src/sky.js'
import { shutter, shutterAmount } from '../src/lens.js'
import { oasis } from '../src/oasis.js'
import { headlights } from '../src/shafts.js'

const noise = windNoise()
assert.deepEqual(noise.image.data, windNoise().image.data)
assert.equal(noise.wrapS, T.RepeatWrapping)
for (let i = 0; i < 4; i++) {
  const values = noise.image.data.filter((_, j) => j % 4 === i)
  assert.ok(Math.max(...values) - Math.min(...values) > 182)
}
function checkPlate(type, convert) {
  const color = [0, 1, 3, 1, 15, 0, 1, 1]
  readSky({ type, image: { width: 1, height: 2, data: color.map(convert) } })
  assert.deepEqual([...skyPlate.image.data.slice(-4)], [0, 64, 128, 255])
}
checkPlate(T.FloatType, (x) => x)
checkPlate(T.HalfFloatType, (x) => T.DataUtils.toHalfFloat(x))

// PMREM input keeps peak radiance bounded and the glass receives
// the same radiance at both resolutions. Decode before averaging.
function environment(compact) {
  const width = 1024,
    height = 512
  const data = new Uint16Array(width * height * 4)
  const encode = T.DataUtils.toHalfFloat
  for (let k = 0; k < data.length; k += 4) {
    data[k] = data[k + 1] = data[k + 2] = data[k + 3] = encode(1)
  }
  for (const k of [0, 4, width * 4, width * 4 + 4]) {
    data[k] = encode(327)
    data[k + 1] = encode(108)
    data[k + 2] = encode(57)
  }
  data[9] = encode(5)
  const image = { data, width, height }
  conditionSky(image, compact)
  assert.equal(image.width, compact ? 512 : 1024)
  assert.equal(image.height, compact ? 256 : 512)
  assert.equal(image.data.length, image.width * image.height * 4)
  const read = (i) => T.DataUtils.fromHalfFloat(image.data.at(i))
  assert.ok(read(0) < 20 && read(0) > 13)
  assert.ok(Math.abs(read(0) / read(1) - 327 / 108) < 0.01)
  assert.equal(read(compact ? 5 : 9), compact ? 2 : 5)
  assert.ok(read(-4) > 1.15 && read(-2) < 0.85)
  assert.equal(read(-1), 1)
  return read(0)
}
assert.equal(environment(true), environment(false))
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(60, 0.55, 0.05, 500)
camera.position.set(0, 2, 8)
camera.lookAt(0, 0, 0)
const group = new T.Group()
const rock = new T.InstancedMesh(
  new T.BoxGeometry(1, 2, 1),
  new T.MeshStandardMaterial(),
  1,
)
rock.setMatrixAt(0, new T.Matrix4())
group.add(rock)
const g = {
  rig: {
    scene,
    sun: { castShadow: false },
    sky: { mesh: new T.Group() },
    ridges: { mesh: new T.Group() },
  },
  scatter: { group },
  sunDir: new T.Vector3(0.82, 0.52, 0),
  renderPos: new T.Vector3(),
  renderQuat: new T.Quaternion(),
  settings: { region: 'liwa', vehicle: { body: 'wagon' } },
  terrain: { surface: { time: 0 }, sand: { uSandTime: { value: 0 } } },
  vehicle: { telemetry: { speedKph: 0 } },
  photo: { active: false },
  extreme: {},
  view: { root: new T.Group() },
  chase: { camera },
  weather: { intensity: 0 },
  timeOfDay: { state: { night: 0, haze: 0.3 } },
}
const update = sandLight(g)
update()
const map = g.terrain.sand.uScatterShade.value,
  version = map.version
const sample = (x, c) => map.image.data[(128 * 256 + x) * 4 + c]
// The one-metre box has a round footprint with 0.49 m radius. Check
// every lit texel, including those right at the edge of the contact.
const radius2 = (0.7 + (1.82 * 0.49) / 0.375) ** 2
for (let j = 122; j <= 134; j++)
  for (let i = 122; i <= 134; i++) {
    const d = (i + 0.5 - 128) ** 2 + (j + 0.5 - 128) ** 2
    const fall = Math.max(0, 1 - d / radius2)
    assert.equal(
      map.image.data[(j * 256 + i) * 4],
      Math.floor(210 * 0.8 * fall * fall),
    )
  }
assert.ok(sample(128, 0) > sample(132, 0))
assert.ok(sample(122, 1) > sample(134, 1))
update()
assert.equal(map.version, version)
g.sunDir.x *= -1
update()
assert.ok(sample(122, 1) < sample(134, 1))
g.sunDir.y = -0.18
update()
assert.equal(sample(134, 1), 0)
assert.ok(sample(128, 0) > 0)
g.renderPos.x = 160
update()
assert.ok(!map.image.data.some(Boolean))
// Nearby boulders must remain grounded even when outside the draw list.
// Rebuilding the scenery at a fixed position must also clear old shadows.
g.groundAt = () => 0
const block = {
  x: 160,
  z: 0,
  height: 4,
  radius: 2,
  floor: 0,
  matrix: new T.Matrix4().makeTranslation(160, 2, 0),
  shell: new T.BoxGeometry(4, 4, 4).attributes.position.array,
}
g.terrain.chaseRocks = [block]
update()
assert.ok(sample(128, 0) > 180)
assert.equal(sample(139, 1), 0)
g.sunDir.y = 0.52
update()
assert.ok(sample(139, 1) > sample(117, 1))
g.sunDir.x *= -1
update()
assert.ok(sample(117, 1) > sample(139, 1))
// Rotate an elongated rock. A circular stamp cannot pass these checks.
// With the sun below the horizon, only the contact channel remains.
g.sunDir.y = -0.1
let readings = 0
g.groundAt = (x, z) => {
  readings++
  return (x - 160) * 0.12 - z * 0.2
}
const slab = {
  x: 160,
  z: 0,
  height: 2,
  radius: 4,
  floor: 0,
  shell: new T.BoxGeometry(8, 2, 1.5).attributes.position.array,
  matrix: new T.Matrix4().makeTranslation(160, 1, 0),
}
g.terrain.chaseRocks = [slab]
update()
assert.ok(sample(136, 0) > 140)
assert.ok(sample(141, 0) > 0 && sample(141, 0) < 12)
assert.equal(sample(142, 0), 0)
assert.equal(readings, 4)
assert.ok(
  Math.abs(slab.slopeX - 0.12) < 1e-5 && Math.abs(slab.slopeZ + 0.2) < 1e-5,
)
g.terrain.surface.time++
update()
assert.equal(readings, 4)
slab.matrix.makeRotationY(Math.PI / 2).setPosition(160, 1, 0)
g.terrain.surface.time++
update()
assert.equal(sample(136, 0), 0)
assert.ok(map.image.data[(136 * 256 + 128) * 4] > 140)
g.terrain.chaseRocks = []
update()
assert.ok(!map.image.data.some(Boolean))
// A cliff contour must not fill a hollow with occlusion.
g.terrain.peaks = [
  {
    x0: 38,
    z0: -2,
    width: 5,
    height: 5,
    rim: new Float32Array([153, 0, 160, -6, 167, 0, 160, 6, 153, 0]),
  },
]
g.terrain.surface.time++
update()
assert.equal(sample(128, 0), 0)
assert.ok(sample(146, 0) > 180)
g.terrain.peaks = []
g.renderPos.x = 0
for (const type of ['crag', 'bluff', 'shale', 'scree']) {
  const bounds = new T.Sphere(new T.Vector3(), 4)
  const boulder = { type, bounds, size: 7, distant: false }
  const pos = new T.Vector3()
  const small = type === 'shale' || type === 'scree'
  const distance = small ? 116 : 40
  const select = (z) => distantOutcrop(boulder, pos.setZ(z), 400)
  assert.equal(select(distance), false)
  assert.equal(select(distance * 1.3), true)
  boulder.distant = true
  assert.equal(select(distance), true)
  assert.equal(select(distance * 0.7), false)
  assert.equal(distantOutcrop(boulder, pos.setZ(12), 12), false)
  assert.equal(distantOutcrop(boulder, pos.setZ(distance * 1.3), 900), false)
}
console.log(
  'Verified boulder contact, sun direction, reset and distance thresholds.',
)
assert.equal(shutterAmount(g, true), 0)
g.vehicle.telemetry.speedKph = 92
assert.ok(
  shutterAmount(g, true) > 0 &&
    shutterAmount(g, true) < shutterAmount(g, false),
)
for (const [obj, key] of [
  [g.photo, 'active'],
  [g, 'paused'],
  [g.chase, 'reducedMotion'],
  [g, 'choosing'],
  [g.extreme, 'destroyed'],
]) {
  obj[key] = true
  assert.equal(shutterAmount(g, false), 0)
  obj[key] = false
}
const focus = shutter(g, true)()
// The near bumper sits below the projected origin. The focus centre
// should match the silhouette, including the vanishing line of the roof.
const profile = [-2.56, 2.56].flatMap((z) =>
  [-1.21, 1.25].map((y) => new T.Vector3(0, y, z).project(camera).y),
)
const expectedY = 0.5 - (Math.min(...profile) + Math.max(...profile)) / 4
assert.ok(
  Math.abs(focus.x - 0.5) < 1e-6 && Math.abs(focus.y - expectedY) < 1e-6,
)
const lamp = new T.SpotLight()
lamp.position.set(0, 0, 0)
// Runtime spotlight target is 26 metres forward. Pitch is in world metres.
lamp.target.position.set(0, -3.4, 26)
g.headlights = {
  lights: [lamp],
  group: new T.Group(),
  intensity: 0.8,
  setNight() {},
}
g.groundAt = () => -10
const lighting = headlights(g, false)
lighting()
const beam = g.headlights.group.children[0]
assert.ok(beam.visible && beam.material.uniforms.reach.value === 32)
assert.equal(lamp.target.position.y, -3.4)
const initial = lamp.intensity,
  angle = lamp.angle
g.timeOfDay.state.night = 1
lighting()
assert.ok(Math.abs(lamp.target.position.y + 1.31) < 0.0001)
assert.ok(lamp.intensity > initial && lamp.angle < angle)
assert.equal(beam.material.uniforms.reach.value, 32)
g.timeOfDay.state.night = 0
g.groundAt = () => 4
lighting()
assert.ok(beam.material.uniforms.reach.value < 5)
g.extreme.destroyed = true
lighting()
assert.ok(!beam.visible)
let renders = 0,
  bound = null
const water = new T.Mesh(
  new T.PlaneGeometry(6, 6).rotateX(-Math.PI / 2),
  new T.MeshStandardMaterial(),
)
water.name = 'Oasis pool'
const original = water.material,
  bank = new T.Group(),
  tree = new T.Mesh()
bank.add(tree, water)
scene.add(bank)
g.rig.renderer = {
  shadowMap: { autoUpdate: true },
  extensions: { has: () => true },
  getRenderTarget: () => bound,
  setRenderTarget: (t) => (bound = t),
  render: (scene, eye) => {
    assert.ok(Math.abs(eye.position.y + camera.position.y) < 1e-6)
    assert.ok(eye.layers.test(tree.layers) && !eye.layers.test(water.layers))
    assert.equal(bound.width, 160)
    renders++
  },
}
const reflect = oasis(g, false, true)
reflect()
const borrowed = water.material
assert.notEqual(borrowed, original)
g.releasePool()
assert.equal(water.material, original)
assert.equal(g.waterline, null)
reflect.sync()
assert.ok(g.waterline)
assert.equal(renders, 1)
assert.equal(bound, null)
assert.equal(g.rig.renderer.shadowMap.autoUpdate, true)
camera.position.z = 65
reflect()
assert.equal(renders, 1)
assert.equal(water.material, original)
console.log(
  'Verified surface noise, contact shade, HDR decoding, camera blur, headlamp occlusion and local reflections.',
)
