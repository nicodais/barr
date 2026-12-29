import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import { herdGround } from '../src/herd-ground.js'
import { groundAt } from '../src/spindrift.js'

const n = 193
const surface = {
  cx: 0,
  cz: 0,
  uniforms: { uContactSize: { value: n } },
  patchY: Float32Array.from({ length: 625 }, (_, i) => {
    const x = 2 * (Math.floor(i / 25) - 12),
      z = 2 * ((i % 25) - 12)
    return 6 + 0.2 * x - 0.31 * z
  }),
  pixels: new Uint8Array(n * n * 4).fill(128),
}
const animal = () => {
  const geometry = new T.BufferGeometry()
  geometry.setAttribute(
    'aPhase',
    new T.InstancedBufferAttribute(new Float32Array([0, 2]), 1),
  )
  return {
    group: new T.Group(),
    coat: { geometry },
    gait: [0, 1],
    timeUniform: { value: 1.6 },
  }
}
const g = {
  camels: animal(),
  wildlife: animal(),
  terrain: { surface },
  sunDir: new T.Vector3(1, 1, 0).normalize(),
  wakeLight: { terrain: () => 1 },
  rig: { scene: new T.Scene(), sun: { castShadow: false } },
}
const herd = herdGround(g)
const mesh = g.rig.scene.getObjectByName('Herd shadows')
const geo = mesh.geometry
const { position, color } = geo.attributes
const inputs = new T.Matrix4().makeTranslation(0, 6, 0).toArray()
const pose = new Float32Array(32)
const grades = new T.InstancedBufferAttribute(new Float32Array(4), 2)
const render = (a = g.camels, d = 5, count = 1, i = 0) => {
  pose.set(inputs, 16)
  herd.begin()
  for (let j = 0; j < count; j++) herd.seat(a, true, i, pose, 16, d, grades)
  herd.submit()
  assert.ok(geo.drawRange.count <= geo.index.count)
  if (!mesh.visible) {
    assert.equal(geo.drawRange.count, 0)
    return 0
  }
  const size = position.updateRanges[0].count / 3
  assert.ok(size <= position.count && size > 0)
  assert.equal(color.updateRanges[0].count, 4 * size)
  for (let k = 0; k < geo.drawRange.count; k++)
    assert.ok(geo.index.getX(k) < size)
  for (let k = 0; k < size; k++) {
    const x = position.getX(k),
      z = position.getZ(k)
    assert.ok(
      Math.abs(position.getY(k) - groundAt(surface, x, z) - 0.025) < 1e-5,
    )
  }
  return size
}
assert.ok(!mesh.visible)
const lit = render()
assert.ok(lit > 0)
assert.ok(pose.slice(0, 16).every((v) => v === 0))
assert.ok(Math.abs(pose[16 + 1] + grades.getX(1) - 0.2) < 1e-5)
assert.ok(Math.abs(pose[16 + 9] + grades.getY(1) + 0.31) < 1e-5)
assert.ok(Math.abs(pose[16 + 13] - 5.991) < 1e-5)
const minX = (n) => {
  let x = Infinity
  for (let i = 0; i < n; i++) x = Math.min(x, position.getX(i))
  return x
}
assert.ok(Math.abs(pose[16 + 9]) < 0.16)
const away = minX(lit)
g.sunDir.x *= -1
assert.ok(minX(render()) > away + 1)
g.rig.sun.castShadow = true
const contact = render()
assert.ok(contact > 0 && contact < lit)
g.rig.sun.castShadow = false
g.wakeLight.terrain = () => 0
assert.equal(render(), contact)
g.wakeLight.terrain = () => 1
g.sunDir.y = -0.2
assert.equal(render(), contact)
g.sunDir.y = 0.7
assert.ok(render(g.camels, 42) < lit)
assert.equal(render(g.camels, 59), 0)
assert.equal(render(g.camels, 5, 60), position.count)
assert.ok(render(g.wildlife, 6, 1, 1) > 0)
const stride = position.array.slice()
g.wildlife.timeUniform.value += 0.13
render(g.wildlife, 6, 1, 1)
assert.ok(position.array.some((v, i) => v !== stride[i]))
g.lap = {}
assert.equal(render(), 0)
delete g.lap
g.camels.gait[0] = -1
assert.equal(render(), 0)
assert.deepEqual([...pose.slice(16)], inputs)
g.camels.gait[0] = 1
g.camels.group.visible = false
assert.equal(render(), 0)
assert.equal(g.rig.scene.children.length, 1)
let disposed = 0
for (const obj of [geo, mesh.material])
  obj.addEventListener('dispose', () => disposed++)
g.camels.coat.geometry.dispose()
assert.equal(disposed, 2)
assert.equal(mesh.parent, null)
console.log(
  'Herd grounding, sun direction, native shadows, animation, visibility, pool and disposal passed',
)
