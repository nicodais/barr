import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import { massif } from '../src/massif.js'
import { sandSea } from '../src/horizon.js'
import { compact } from '../src/compact.js'
import { prepareVehicle, roadWheel } from '../src/road-wheels.js'

// A mountain vertex projected anywhere inside the viewport must still
// belong to at least one triangle in the submitted slice of the ring.
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(60, 1, 0.04, 5500)
const fog = new T.Fog(0xf1d9b2, 120, 920)
sandSea({ scene, fog, ridges: { mesh: new T.Mesh() } }, true)
const sea = scene.getObjectByName('Erg')
const rock = new T.Mesh(massif('fossilrock'))
const forward = new T.Vector3(),
  point = new T.Vector3()
const pv = new T.Matrix4()
const vp = new T.Frustum()
let checks = 0
for (const ring of [rock, sea]) {
  const geo = ring.geometry,
    p = geo.attributes.position
  const mask = new Uint8Array(p.count)
  const full = geo.index.array.slice()
  let skipped = 0
  for (let i = 0; i < 144; i++) {
    camera.position.set(
      Math.sin(i) * 2700,
      210 * Math.cos(i * 3),
      Math.cos(i) * 2700,
    )
    ring.position.copy(camera.position).multiplyScalar(0.93)
    ring.position.y *= 0.71
    camera.rotation.set(
      Math.sin(i * 5) * 1.34,
      i * 0.38,
      Math.sin(i * 0.071) * 0.79,
      'YXZ',
    )
    camera.aspect = [384 / 880, 1, 19 / 9, 32 / 9][i % 4]
    camera.fov = [42, 57, 81][i % 3]
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    camera.getWorldDirection(forward)
    geo.userData.skyline(ring, camera, forward)
    pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    vp.setFromProjectionMatrix(pv, camera.coordinateSystem)
    mask.fill(0)
    const count = geo.drawRange.count
    assert.equal(count % 6, 0)
    assert.ok(count > 0 && count <= full.length)
    skipped += 1 - count / full.length
    for (let j = 0; j < count; j++) mask[geo.index.array[j]] = 1
    for (let j = 0; j < p.count; j++) {
      if (mask[j]) continue
      point.fromBufferAttribute(p, j).add(ring.position)
      if (vp.containsPoint(point))
        assert.fail('missing ridge at camera ' + i + ' vertex ' + j)
      checks++
    }
  }
  assert.ok(skipped > 12)
}
console.log(
  'Verified ' +
    checks +
    ' excluded horizon vertices across 288 banked and zoomed views.',
)

// Exact indexing must retain every seam, triangle and vertex attribute.
const ref = new T.SphereGeometry(1, 32, 18).toNonIndexed()
const packed = ref.clone()
packed.setIndex(
  Array.from({ length: ref.attributes.position.count }, (_, i) => i),
)
compact(packed, 0, true)
assert.ok(
  packed.attributes.position.count < ref.attributes.position.count * 0.3,
)
const restored = packed.toNonIndexed()
for (const [key, attr] of Object.entries(ref.attributes))
  assert.deepEqual(restored.attributes[key].array, attr.array)

for (const style of ['steel', 'alloy', 'beadlock']) {
  const { tyre, rim } = roadWheel(style)
  for (const part of [tyre, rim]) {
    const p = part.attributes.position
    assert.ok(part.index.count < 7800)
    assert.ok(part.index.array.every((k) => k < p.count))
    for (const a of Object.values(part.attributes))
      assert.ok(a.array.every(Number.isFinite))
    let radius = 0
    for (let i = 0; i < p.count; i++)
      radius = Math.max(radius, Math.hypot(p.getY(i), p.getZ(i)))
    if (part === tyre) assert.ok(radius > 0.419 && radius < 0.428)
    else assert.ok(radius > 0.219 && radius < 0.28)
  }
  const root = new T.Group()
  let freed = 0
  const wheels = Array.from({ length: 4 }, () => {
    const mount = new T.Group(),
      spin = new T.Group()
    mount.add(spin)
    spin.add(new T.Mesh(tyre), new T.Mesh(rim), new T.Mesh())
    mount.userData.spin = spin
    root.add(mount)
    return mount
  })
  const view = {
    root,
    wheels,
    dispose() {
      for (const w of wheels)
        assert.equal(w.userData.spin.children[0].geometry, tyre)
    },
  }
  prepareVehicle(view, { body: 'wagon', wheels: style })
  const [rubber, metal, fasteners] = wheels[0].userData.spin.children
  const inspect = (distance) => {
    camera.position.set(0, 0, distance)
    camera.fov = 60
    camera.updateProjectionMatrix()
    view.wheelDetail(camera, 720)
  }
  inspect(15)
  assert.notEqual(rubber.geometry, tyre)
  assert.equal(fasteners.visible, false)
  const small = rubber.geometry
  for (const obj of [rubber, metal])
    obj.geometry.addEventListener('dispose', () => freed++)
  inspect(7.6)
  assert.equal(rubber.geometry, small)
  inspect(4)
  assert.equal(rubber.geometry, tyre)
  assert.equal(fasteners.visible, true)
  inspect(7.6)
  assert.equal(rubber.geometry, tyre)
  inspect(15)
  view.dispose()
  assert.equal(freed, 2)
}
console.log(
  'Verified vehicle reindexing, wheel dimensions, transitions and release.',
)

import { behindDune } from '../src/dune-sight.js'
// Test both axes and signs. Keep the target while any edge of it peeks
// above a crest, in a notch, in a tile gap, or behind an inactive mesh.
const geometry = new T.BufferGeometry()
const N = 64
geometry.userData.resolution = N
const positions = new T.BufferAttribute(new Float32Array((N + 1) ** 2 * 3), 3)
geometry.setAttribute('position', positions)
const terrain = { chunks: new Map() }
const mesh = new T.Mesh(geometry)
const eye = new T.Vector3(),
  target = new T.Vector3()
for (const along of [true, false])
  for (const sign of [1, -1]) {
    terrain.chunks.clear()
    terrain.chunks.set('0,0', { mesh })
    for (let i = 0; i <= N; i++)
      for (let j = 0; j <= N; j++) {
        positions.setXYZ(
          i * (N + 1) + j,
          2 * i,
          (along ? i : j) === 32 ? 20 : 1,
          2 * j,
        )
      }
    const point = (d, h) =>
      new T.Vector3(64 + (along ? sign * d : 0), h, 64 + (along ? 0 : sign * d))
    eye.copy(point(-44, 5))
    target.copy(point(44, 6))
    assert.equal(behindDune(terrain, eye, target, 4), true)
    assert.equal(behindDune(terrain, eye, point(44, 35), 4), false)
    assert.equal(behindDune(terrain, eye, point(-5, 2), 2), false)
    assert.equal(behindDune(terrain, eye, point(-14, 3), 5), false)
    mesh.visible = false
    assert.equal(behindDune(terrain, eye, target, 4), false)
    mesh.visible = true
    positions.setY((along ? 32 : 33) * (N + 1) + (along ? 33 : 32), 1)
    assert.equal(behindDune(terrain, eye, target, 4), false)
    terrain.chunks.clear()
    assert.equal(behindDune(terrain, eye, target, 4), false)
  }
console.log(
  'Verified crest visibility, including narrow gaps and missing tiles.',
)
