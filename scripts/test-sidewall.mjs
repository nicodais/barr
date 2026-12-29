import assert from 'node:assert/strict'
import { Group, Mesh, MeshStandardMaterial, Vector3 } from 'three/webgpu'
import { sidewalls, wallTravel } from '../src/sidewall.js'
const original = new MeshStandardMaterial({ color: 0x111111 })
const root = new Group()
const mounts = Array.from({ length: 4 }, () => {
  const rim = new Mesh(),
    rubber = new Mesh(undefined, original)
  const spin = new Group(),
    hub = new Group()
  spin.add(rubber, rim)
  hub.userData.spin = spin
  hub.add(spin)
  root.add(hub)
  return hub
})
const view = {
  root,
  wheels: mounts,
  dispose() {},
  update(wheels) {
    mounts.forEach((m, i) => {
      m.position.y = wheels[i].y
      m.rotation.y = wheels[i].steer
      m.userData.spin.rotation.x = wheels[i].spin
    })
  },
}
const wheels = Array.from({ length: 4 }, () => ({
  steer: 0,
  spin: 0,
  y: -0.58,
  contact: true,
  normalX: 0,
  normalY: 1,
  normalZ: 0,
}))
const soil = {
  wheels: Array.from({ length: 4 }, () => ({
    press: 1,
    bank: 0.28,
    shear: 0.46,
  })),
}
const g = { view, vehicle: { wheels, soil }, psi: 22 }
view.update(wheels)
const attach = sidewalls(g)
attach()
attach()
const rims = mounts.map((o) => o.userData.spin.children[1])
const mats = mounts.map((o) => o.userData.spin.children[0].material)
assert.equal(new Set(mats).size, 4)
let disposed = 0
for (const m of mats) {
  const shader = { uniforms: {}, vertexShader: '#include <begin_vertex>' }
  m.onBeforeCompile(shader)
  assert.ok(shader.vertexShader.includes('float bulge'))
  assert.equal(shader.uniforms.uWall.value, m.compression)
  m.addEventListener('dispose', () => disposed++)
}
const w = soil.wheels[2]
assert.ok(
  wallTravel(w, 15) > wallTravel(w, 22) &&
    wallTravel(w, 22) > wallTravel(w, 35),
)
w.press = 1.7
w.bank = 1
assert.equal(wallTravel(w, 15), 0.044)
for (let i = 0; i < 288; i++) {
  const a = i * 0.24
  root.rotation.z = Math.sin(a) * 0.74
  g.psi = 15 + (i % 21)
  for (const k of wheels) {
    k.spin = a
    k.steer = Math.cos(a) * 0.5
  }
  view.update(wheels, 20)
  for (let j = 0; j < 4; j++) {
    const q = mats[j].compression
    const deflection =
      wallTravel(soil.wheels[j], g.psi) *
      Math.min(1, Math.cos(root.rotation.z) * 1.26)
    assert.ok(Math.abs(q.w - deflection) < 0.0001)
    assert.ok(Math.abs(mounts[j].position.y + q.w + 0.58) < 0.0001)
    const n = new Vector3(0, q.y, q.z).applyQuaternion(
      mounts[j].userData.spin.quaternion,
    )
    assert.ok(n.y > 0.91)
    assert.equal(rims[j].material.compression, undefined)
  }
}
wheels[1].contact = false
view.update(wheels)
assert.equal(mats[1].compression.w, 0)
assert.equal(mounts[1].position.y, -0.58)
g.highlights = { active: true }
view.update(wheels)
for (const m of mats) assert.equal(m.compression.w, 0)
// Scrub a stored hard turn with different tyre pressure. No live wheel
// positions or soil readings should leak into the playback pose.
root.rotation.set(0, 0, 0)
const stored = wheels.map((w) => ({
  ...w,
  press: 1.24,
  bank: 0.81,
  shear: -0.71,
}))
g.highlights.state = { wheels: stored, psi: 15 }
view.update(stored)
assert.ok(Math.abs(mats[0].compression.w - wallTravel(stored[0], 15)) < 1e-6)
assert.ok(mats[0].compression.x > 0)
assert.equal(mats[1].compression.w, 0)
assert.equal(soil.wheels[0].press, 1)
view.dispose()
assert.equal(disposed, 4)
console.log(
  'Sidewalls · 288 spin and bank angles, pressure, takeoff, rim separation and release',
)
