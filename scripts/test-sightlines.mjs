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
const ridges = { mesh: new T.Mesh(), region: 'liwa' }
const illuminate = sandSea({ scene, fog, ridges }, true)
const sea = scene.getObjectByName('Erg')
const rock = new T.Mesh(massif('fossilrock'))

// Only the mobile WebGL depth pass can change panorama order here.
for (const [phone, webgl] of [[true, true], [true, false], [false, true]]) {
  const stage = new T.Scene()
  const sky = { mesh: new T.Mesh() }
  const ridge = { mesh: new T.Mesh() }
  sky.mesh.renderOrder = -1000
  const renderer = { isWebGLRenderer: webgl }
  sandSea({ scene: stage, fog, renderer, sky, ridges: ridge }, true, phone)
  const horizon = stage.getObjectByName('Erg')
  assert.equal(ridge.mesh.material.depthWrite, false)
  assert.equal(horizon.material.depthWrite, true)
  assert.deepEqual(
    [sky.mesh.renderOrder, ridge.mesh.renderOrder, horizon.renderOrder],
    phone && webgl ? [1000, 1001, 1002] : [-1000, -900, -800],
  )
}

// Every regional panorama closes at north with matching normals and
// whole UV periods. Liwa and its derby are ergs without a rocky range.
for (const region of [
  'liwa',
  'sunbowl',
  'badayer',
  'lahbab',
  'fossilrock',
  'switchback',
]) {
  const g = region === 'fossilrock' ? rock.geometry : massif(region)
  const { position, normal, aRidge } = g.attributes
  const desert = region === 'liwa' || region === 'sunbowl'
  assert.ok(g.index.array instanceof Uint16Array && position.count < 65536)
  assert.ok(g.index.array.every((i) => i < position.count))
  let rows = 0
  while (rows < position.count && aRidge.getZ(rows) < 1) rows++
  assert.ok(rows < position.count)
  rows++
  const span = position.count / (desert ? 2 : 3)
  let peaks = 0
  for (let i = 0; i < position.count; i++) {
    const rockiness = aRidge.getY(i)
    assert.equal(rockiness === 0, desert)
    if (aRidge.getZ(i) === 1) peaks = Math.max(peaks, position.getY(i))
    if (i % span >= rows) continue
    const j = i + span - rows
    for (const attr of [position, normal]) {
      assert.equal(attr.getX(i), attr.getX(j))
      assert.equal(attr.getY(i), attr.getY(j))
      assert.equal(attr.getZ(i), attr.getZ(j))
    }
    const repeat = aRidge.getW(j) - aRidge.getW(i)
    assert.ok(repeat >= 3.99 && Math.abs(Math.round(repeat) - repeat) < 1e-5)
  }
  assert.ok(desert ? peaks < 100 : peaks > 100)
  if (g !== rock.geometry) g.dispose()
}
// No folds back on themselves, and no triangle spans the opposite
// side of the horizon, even where the last angular column wraps to 0.
const dune = sea.geometry,
  vertex = dune.attributes.position
assert.ok(dune.index.count / 3 < 23000)
const radial = (k) => Math.hypot(vertex.getX(k), vertex.getZ(k))
for (let i = 0; i < dune.index.count; i += 6) {
  const a = dune.index.getX(i),
    b = dune.index.getX(i + 1),
    c = dune.index.getX(i + 2)
  const run = radial(b) - radial(a)
  assert.ok(run > 0)
  // A thin radial wedge could previously be steeper than 60 degrees
  // and produce a dark vertical bar all the way down a sunlit face.
  assert.ok(Math.abs(vertex.getY(b) - vertex.getY(a)) < 0.83 * run)
  const cross =
    vertex.getZ(b) * vertex.getX(c) - vertex.getX(b) * vertex.getZ(c)
  assert.ok(cross > 0 && cross < 0.03 * radial(b) * radial(c))
}
const key = new T.Vector3(0.7, 0.25, 0.4).normalize(),
  viewpoint = new T.Vector3()
const color = dune.attributes.color
illuminate(key, viewpoint, 0.22)
const first = color.array.slice(),
  version = color.version
illuminate(key, viewpoint, 0.22)
assert.equal(color.version, version)
ridges.region = 'fossilrock'
illuminate(key, viewpoint, 0.22)
assert.ok(sea.rotation.y && color.version > version)
assert.notDeepEqual(color.array, first)
assert.ok(color.normalized && color.array instanceof Uint8Array)
assert.equal(color.itemSize, 4)
const scale = sea.material.color.r / fog.color.r
assert.ok(scale > 1 && scale < 1.6)
for (let k = 0; k < color.count; k++) {
  assert.equal(color.getW(k), 1)
  for (const channel of [color.getX(k), color.getY(k), color.getZ(k)]) {
    assert.ok(channel * scale > 0 && channel * scale < 1.6)
  }
}
ridges.region = 'liwa'
illuminate(key, viewpoint, 0.22)
assert.deepEqual(color.array, first)
// The first dune should hide the outer tile edge without sliding through
// nearer scenery as the player travels a long way from the start.
const foot = radial(dune.index.getX(1)) * sea.scale.x
for (const eye of [
  new T.Vector3(235, 161, -345),
  new T.Vector3(-2850, 22, 1990),
  new T.Vector3(12400, 95, 6100),
]) {
  illuminate(key, eye, 0.22)
  const offset = Math.hypot(eye.x - sea.position.x, eye.z - sea.position.z)
  assert.ok(foot - offset >= 719.99 && foot + offset < fog.far)
  assert.equal(color.version, version + 2)
}
// Check clarity and continuity around the whole belt, including the wrap
// to north. A featureless grey ring must not pass by having no stripes.
const deltas = []
for (let a = 0; a < 10; a++) {
  illuminate(
    new T.Vector3(Math.cos(a), a * 0.56, Math.sin(a)).normalize(),
    viewpoint,
    0,
  )
  for (let i = 0; i < dune.index.count; i += 6) {
    const b = dune.index.getX(i + 1),
      c = dune.index.getX(i + 2)
    deltas.push(scale * Math.abs(color.getX(b) - color.getX(c)))
  }
}
deltas.sort((a, b) => a - b)
assert.ok(deltas[Math.floor(0.95 * deltas.length)] > 0.03)
assert.ok(deltas[Math.floor(0.99 * deltas.length)] < 0.15)
console.log(
  'Verified regional ridge seams, ordered dune faces, sun and area changes.',
)

const point = new T.Vector3()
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
    if (ring === sea) ring.rotation.y = 0.127 * i
    camera.coordinateSystem =
      i % 2 ? T.WebGPUCoordinateSystem : T.WebGLCoordinateSystem
    camera.aspect = [384 / 880, 1, 19 / 9, 32 / 9][i % 4]
    camera.fov = [42, 57, 81][i % 3]
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    geo.userData.skyline(ring, camera)
    const version = geo.index.version
    geo.userData.skyline(ring, camera)
    assert.equal(geo.index.version, version)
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
      point.fromBufferAttribute(p, j).applyMatrix4(ring.matrixWorld)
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
    const sector = point(1100, 100)
    assert.ok(behindDune(terrain, eye, sector, 125, true))
    assert.ok(!behindDune(terrain, eye, point(1100, 400), 125, true))
    // Compare the index stream at a stationary camera with and without
    // the obstructing row. Include a bank and independent belt rotation.
    camera.position.copy(eye)
    camera.lookAt(target)
    camera.rotateZ(0.21 * sign)
    camera.aspect = 1.1
    camera.fov = 28
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    sea.position.copy(eye)
    sea.rotation.y = 0.43 * sign
    const clip = dune.userData.skyline
    clip(sea, camera)
    const full = dune.drawRange.count
    const stream = dune.index.array.slice(0, full)
    clip(sea, camera, terrain)
    const covered = dune.drawRange.count
    assert.ok(covered < full)
    const revision = dune.index.version
    clip(sea, camera, terrain)
    assert.equal(dune.index.version, revision)
    mesh.visible = false
    clip(sea, camera, terrain)
    assert.deepEqual(dune.index.array.slice(0, dune.drawRange.count), stream)
    mesh.visible = true
    assert.equal(behindDune(terrain, eye, target, 4), true)
    assert.equal(behindDune(terrain, eye, point(44, 35), 4), false)
    assert.equal(behindDune(terrain, eye, point(-5, 2), 2), false)
    assert.equal(behindDune(terrain, eye, point(-14, 3), 5), false)
    mesh.visible = false
    assert.equal(behindDune(terrain, eye, target, 4), false)
    mesh.visible = true
    positions.setY((along ? 32 : 33) * (N + 1) + (along ? 33 : 32), 1)
    assert.equal(behindDune(terrain, eye, target, 4), false)
    assert.equal(behindDune(terrain, eye, sector, 125, true), false)
    clip(sea, camera, terrain)
    assert.ok(dune.drawRange.count > covered)
    terrain.chunks.clear()
    clip(sea, camera, terrain)
    assert.deepEqual(dune.index.array.slice(0, dune.drawRange.count), stream)
    assert.equal(behindDune(terrain, eye, target, 4), false)
  }
console.log(
  'Verified crest visibility, including narrow gaps and missing tiles.',
)
