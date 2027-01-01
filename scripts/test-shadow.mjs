import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import { bake, profiles } from '../src/occlusion.js'
import { silhouette } from '../src/silhouette.js'
import { summit, addPeaks } from '../src/relief.js'
import { skyline } from '../src/daylight.js'
import {
  formation,
  formationIndex,
  groundStone,
  cliffRanges,
  cliffDetail,
} from '../src/geology.js'

// A shared, immutable triangle list still needs independent rock faces,
// a closed cap, smooth joint normals and a readable shadow grid.
{
  const shared = formationIndex()
  const hash = (seed, i) => (Math.sin(seed * 13.41 + i * 7.73) + 1) / 2
  const shapes = [2, 9, 42].map((seed) =>
    formation(19, 22, seed, hash, 0xe6ccb2, shared),
  )
  assert.equal(new Set(shapes.map((g) => g.index)).size, 1)
  assert.equal(new Set(shapes.map((g) => g.attributes.position)).size, 3)
  const original = shared.array.slice()
  const ranges = cliffRanges(shared)
  assert.equal(ranges.near + ranges.far, ranges.index.count)
  assert.ok(ranges.far < ranges.near / 2)
  assert.deepEqual(ranges.index.array.slice(0, ranges.near), original)
  for (const geometry of shapes) {
    const { position, normal } = geometry.attributes
    assert.ok(shared.array.every((i) => i < position.count))
    const top = position.count - 1
    let caps = 0
    for (let i = 0; i < shared.count; i += 3) {
      const a = shared.getX(i),
        b = shared.getX(i + 1),
        c = shared.getX(i + 2)
      assert.ok(a !== b && a !== c && b !== c)
      if (c === top) caps++
    }
    assert.ok(caps > 0 && top % (caps + 1) === 0)
    for (let i = 0; i < top; i += caps + 1)
      for (const attr of [position, normal]) {
        const p = new T.Vector3().fromBufferAttribute(attr, i)
        assert.ok(
          p.distanceTo(new T.Vector3().fromBufferAttribute(attr, i + caps)) <
            1e-5,
        )
      }
    const mesh = new T.Mesh(geometry)
    const before = summit(mesh)
    const rim = groundStone({ groundAt: (x, z) => 0.12 * x + 0.04 * z }, mesh)
    assert.equal(rim.length, 2 * (caps + 1))
    assert.deepEqual(rim.slice(0, 2), rim.slice(-2))
    assert.ok(rim.every(Number.isFinite))
    assert.deepEqual(summit(mesh), before)
    assert.ok(before.grid.some((y) => y > 8))
    geometry.setIndex(ranges.index)
    geometry.setDrawRange(0, ranges.near)
    // Radius in projected pixels. A zoom through the dead band should
    // neither alternate buffers nor drop a column of the broken cap.
    const center = geometry.boundingSphere.center
    const eye = center.clone(),
      r = geometry.boundingSphere.radius
    const select = (pixels, focal = 500) => {
      eye.z = center.z + (r * focal) / pixels
      cliffDetail(geometry, ranges, eye, center, focal)
      assert.equal(geometry.index, ranges.index)
      return geometry.drawRange.count
    }
    assert.ok(geometry.index.array.every((v) => v <= top))
    assert.equal(select(90), ranges.near)
    assert.equal(select(80), ranges.far)
    assert.equal(select(100), ranges.far)
    assert.equal(select(110), ranges.near)
    assert.equal(select(40, 20), ranges.near)
    const far = ranges.index.array.subarray(ranges.near)
    assert.deepEqual(far.slice(0, caps * 12), original.slice(0, caps * 12))
    assert.deepEqual(far.slice(-caps * 9), original.slice(-caps * 9))
    geometry.dispose()
    assert.deepEqual(shared.array, original)
  }
  console.log(
    'Verified shared cliff topology, independent peaks and contact shading.',
  )
}

const mat = new T.MeshStandardMaterial()
const outcrop = new T.Mesh(new T.BoxGeometry(17, 13, 19), mat)
outcrop.position.set(0, 5.5, 0)
outcrop.rotation.y = 0.563
outcrop.updateMatrix()
const peak = summit(outcrop)
const h = new Float32Array(4096)
addPeaks(h, 64, -32, -32, [peak])
assert.equal(h[32 * 64 + 32], 12)
const shade = new Uint8Array(4096)
skyline(h, shade, new T.Vector3(1, 0.21, 0).normalize(), 64, 4)
assert.ok(shade[32 * 64 + 26] > 172 && shade[32 * 64 + 38] === 0)
h.fill(0)
addPeaks(h, 64, 4, 39, [peak])
assert.equal(
  h.some((x) => x !== 0),
  false,
)
// Reuse the same two scan lines as the streaming atlas. Mirrored and
// transposed landscapes must cast the same shadow at both texture edges,
// including across missing tiles. The ceiling also shades airborne sand.
{
  const n = 64
  const rows = [new Float32Array(n), new Float32Array(n)]
  const heights = new Float32Array(n * n)
  const roof = new Float32Array(n * n)
  const mask = new Uint8Array(n * n)
  const reference = new Uint8Array(n * n)
  const referenceRoof = new Float32Array(n * n)
  const at = (x, z) =>
    x < 9 && z < 28 ? -9999 : Math.sin(x * 0.47) * 9 + Math.cos(z * 0.3) * 3
  for (let i = 0; i < n * n; ++i) heights[i] = at(i % n, Math.floor(i / n))
  skyline(
    heights,
    reference,
    new T.Vector3(1, 0.23, 0.34).normalize(),
    n,
    1,
    rows,
    referenceRoof,
  )
  assert.ok(reference.some((v) => v > 100))
  for (const across of [true, false])
    for (const dx of [-1, 1])
      for (const dz of [-1, 1]) {
        const idx = (x, z) => {
          const a = dx > 0 ? x : n - 1 - x,
            b = dz > 0 ? z : n - 1 - z
          return across ? a + n * b : b + n * a
        }
        for (let x = 0; x < n; x++)
          for (let z = 0; z < n; z++) heights[idx(x, z)] = at(x, z)
        mask.fill(255)
        roof.fill(123)
        const sun = across
          ? new T.Vector3(dx, 0.23, 0.34 * dz)
          : new T.Vector3(0.34 * dz, 0.23, dx)
        skyline(heights, mask, sun.normalize(), n, 1, rows, roof)
        for (let x = 0; x < n; x++)
          for (let z = 0; z < n; z++) {
            assert.equal(mask[idx(x, z)], reference[x + n * z])
            assert.equal(roof[idx(x, z)], referenceRoof[x + n * z])
          }
      }
  skyline(heights, mask, new T.Vector3(0, -1, 0), n, 1, rows, roof)
  assert.ok(mask.every((v) => v === 0) && roof.every((v) => v === -9999))
}
const root = new T.Group(),
  mount = new T.Group(),
  frame = new T.Group()
root.add(mount)
mount.add(frame)
frame.add(new T.Mesh(new T.BoxGeometry(1.74, 1.21, 4.4, 8, 7, 11), mat))
bake(frame, 'wagon')
assert.ok(profiles.get(frame).length > 1000)
const wheels = Array.from({ length: 4 }, (_, i) => {
  const w = new T.Group()
  w.position.set(i % 2 ? 0.95 : -0.95, -0.58, i < 2 ? 1.39 : -1.39)
  root.add(w)
  return w
})
const g = {
  terrain: { sand: {} },
  rig: { sun: { castShadow: false } },
  view: { root, wheels },
  vehicle: { telemetry: { wheelsOnGround: 4 } },
  settings: { vehicle: { body: 'wagon' } },
  renderPos: root.position,
  sunDir: new T.Vector3(1, 0.39, 0).normalize(),
  extreme: { destroyed: false },
}
const cast = silhouette(g)
const u = g.terrain.sand
const map = u.uBodyMap.value
function update() {
  root.updateMatrixWorld()
  cast()
  // Both sand shaders elide the body lookup beyond the projected
  // square. The unbounded sample must clamp to a fully clear border.
  const { data, width, height } = map.image
  assert.equal(map.wrapS, T.ClampToEdgeWrapping)
  assert.equal(map.wrapT, T.ClampToEdgeWrapping)
  assert.equal(map.generateMipmaps, false)
  for (let i = 0; i < width * height; i++) {
    const x = i % width,
      y = Math.floor(i / width)
    if (x < 2 || y < 2 || x >= width - 2 || y >= height - 2)
      assert.equal(data[i * 4], 0)
  }
  return map.version
}
const initial = update()
g.visualContacts = wheels.map((w, i) => ({
  contact: i !== 2,
  contactX: w.position.x,
  contactZ: w.position.z,
}))
update()
assert.deepEqual(u.uWheelShade.value.toArray(), [0.47, 0.47, 0, 0.47])
assert.equal(u.uWheelX.value.y, wheels[1].position.x)
assert.equal(u.uWheelZ.value.w, wheels[3].position.z)
g.vehicle.soil = {
  wheels: [{ press: 0.015 }, { press: 0.78 }, { press: 1.4 }, { press: 1.6 }],
}
update()
const [light, normal, air, loaded] = u.uWheelShade.value.toArray()
assert.ok(light > 0.3 && light < normal && normal < loaded && loaded < 0.56)
assert.equal(air, 0)
delete g.vehicle.soil
for (const w of g.visualContacts) w.contact = false
update()
assert.equal(u.uWheelShade.value.length(), 0)
const pixels = map.image.data
const amount = () => pixels.reduce((sum, v) => sum + (v > 127 ? 1 : 0), 0)
const side = amount()
assert.ok(side > 850 && side < 3200)
assert.equal(u.uCastV.value.w, 1)
root.position.set(100, 36, -120)
assert.equal(update(), initial)
root.rotation.y = Math.PI / 2
assert.equal(update(), initial + 1)
assert.ok(amount() < side * 0.82)
wheels[2].position.y -= 0.25
assert.equal(update(), initial + 2)
g.vehicle.telemetry.wheelsOnGround = 0
assert.equal(update(), initial + 3)
g.rig.sun.castShadow = true
update()
assert.equal(u.uCastV.value.w, 0)
g.extreme.destroyed = true
update()
assert.equal(u.uCastU.value.w, 0)
console.log(
  'Ridge and chassis shadows · crest, side, end, axle travel, reuse, flight & disable',
)

// Compare the moving cache with a full rebuild for each state. Test a
// newly arrived tile, a different sun angle, an LOD switch and removal.
import { terrainShade } from '../src/daylight.js'
{
  const terrain = {
    sand: {},
    pending: [],
    chunks: new Map(),
    revision: 0,
    surface: { time: 0 },
    peaks: [peak],
    chaseRocks: [{ x: 55, z: 23, height: 5, radius: 4 }],
    distant: { sample() {}, version: 1 },
  }
  const game = {
    terrain,
    settings: { region: 'liwa' },
    wakeLight: { bind() {} },
  }
  const atlas = terrainShade(game, true)
  const sun = new T.Vector3(0.86, 0.21, 0.54).normalize()
  const pos = new T.Vector3()
  function sample() {
    terrain.surface.time += 0.58
    atlas(sun, pos, 0.04)
    const rebuild = { ...terrain, sand: {} }
    terrainShade({ ...game, terrain: rebuild })(sun, pos, 0.04)
    const a = terrain.sand.uReliefMap.value
    assert.deepEqual(a.image.data, rebuild.sand.uReliefMap.value.image.data)
    assert.deepEqual(
      terrain.sand.uReliefArea.value,
      rebuild.sand.uReliefArea.value,
    )
    return a.version
  }
  function add(cx, cz, r) {
    const stride = r + 1
    const array = new Float32Array((stride * stride + stride * 8) * 3)
    for (let i = 0; i < stride; i++)
      for (let j = 0; j < stride; j++)
        array[3 * (i * stride + j) + 1] =
          Math.sin(i * 0.33 + cx) * 8 + Math.sin(0.32 * j - cz) * 5
    terrain.chunks.set(cx + ',' + cz, {
      cx,
      cz,
      mesh: { geometry: { attributes: { position: { array } } } },
      revision: ++terrain.revision,
    })
  }
  add(-1, -1, 64)
  add(0, -1, 32)
  add(-1, 0, 8)
  const first = sample()
  terrain.distant.version++
  assert.equal(sample(), first)
  sun.set(-0.86, 0.16, 0.2).normalize()
  assert.ok(sample() > first)
  add(0, -1, 16)
  sample()
  add(0, 0, 32)
  sample()
  terrain.chunks.delete('-1,-1')
  terrain.revision++
  sample()
  for (const [x, z] of [
    [66, 0],
    [-130, 131],
    [145, -129],
    [129, 127],
    [2048, 0],
    [0, 0],
  ]) {
    pos.set(x, 0, z)
    sample()
  }
  // Fully populated borders expose stale fades and the four-sample
  // padding when reversing over a seam. Change an interior tile mid-shift.
  for (let cx = -5; cx <= 4; cx++)
    for (let cz = -5; cz <= 4; cz++) add(cx, cz, 32)
  sample()
  for (const [x, z] of [
    [128, 0],
    [0, 0],
    [0, -128],
    [0, 0],
    [-128, 0],
    [0, 0],
    [0, 128],
    [0, 0],
  ]) {
    pos.set(x, 0, z)
    add(0, 1, x || z ? 16 : 32)
    sample()
  }
  terrain.peaks = []
  terrain.chaseRocks = []
  sample()
}

// Additional distant cover may only darken ambient light. Protect the
// sun mask and the two packed channels that identify the driving line.
import { stoneCover } from '../src/rock-shade.js'
{
  const n = 128
  const map = new Uint8Array(n * n * 4).fill(17)
  const area = new T.Vector4(-258, -258, 1 / 512, 1)
  const e = new T.Vector3()
  const rock = { x: 64, z: 0, height: 3, radius: 5 }
  stoneCover({ chaseRocks: [rock, { ...rock, x: -232 }] }, map, n, 4, area, e)
  assert.equal(map[(64 * n + 80) * 4 + 1], 240)
  assert.equal(map[(64 * n + 6) * 4 + 1], 17)
  assert.ok(map.every((v, i) => i % 4 === 1 || v === 17))
}
import { fogCull } from '../src/visibility.js'
import { towerProfile } from '../src/tower.js'
{
  const world = new T.Group(),
    area = new T.Group(),
    monument = new T.Group()
  const wall = new T.Group()
  world.add(area)
  area.add(monument)
  monument.add(wall)
  towerProfile(monument, 0, 0, 200)
  const far = monument.children[1]
  const hidden = [],
    eye = new T.Vector3(),
    dir = new T.Vector3(0, 0, 1)
  monument.userData.landmarkBounds = new T.Sphere(new T.Vector3(0, 0, 200), 18)
  // Without a shadow pass, cull hidden sites before changing detail or
  // updating an animated camp. Restoring the site must allow the next view.
  let changes = 0
  monument.firelight = () => changes++
  fogCull(eye, dir, 210, world, hidden, null, 330, {
    intersectsSphere: () => false,
  })
  assert.equal(changes, 0)
  assert.equal(hidden.pop(), monument)
  monument.visible = true
  fogCull(eye, dir, 210, world, hidden)
  assert.equal(changes, 1)
  assert.equal(far.visible, true)
  assert.equal(wall.visible, false)
  assert.ok(far.children[0].geometry.index.count < 6000)
  fogCull(eye, dir, 183, world, hidden)
  assert.equal(monument.visible, true)
  fogCull(eye, dir, 158, world, hidden)
  assert.deepEqual(hidden, [monument])
  hidden.pop().visible = true
  eye.z = 70
  fogCull(eye, dir, 101, world, hidden)
  assert.equal(far.visible, true)
  hidden.pop().visible = true
  eye.z = 96
  fogCull(eye, dir, 110, world, hidden)
  assert.equal(far.visible, false)
  assert.equal(wall.visible, true)
}

{
  const { ambient } = await import('../src/relief.js')
  const n = 256,
    h = new Float32Array(n * n),
    a = new Uint8Array(n * n),
    b = new Uint8Array(a.length)
  const changes = new Uint8Array(64)
  for (let i = 0; i < h.length; i++) h[i] = Math.cos(i * 0.0172) * 14
  ambient(h, a, n)
  for (const cells of [
    [2, 6, 14],
    [9, 18, 25, 29, 46],
    [44, 56, 63],
    [3, 4, 23],
  ]) {
    changes.fill(0)
    for (const c of cells) {
      const x = (c % 8) * 32,
        z = (c >> 3) * 32
      changes[c] = 1
      for (let j = z; j < z + 32; j++)
        h.fill(c % 2 ? 17 : -9999, j * n + x, j * n + x + 32)
    }
    ambient(h, a, n, changes)
    ambient(h, b, n)
    assert.deepEqual(a, b)
  }
  console.log('Local terrain shade matches full horizon update at tile seams')
}

// Every incremental change must agree with an independent full projection,
// including sky height in the drifting spray, all octants and missing tiles.
{
  const n = 128,
    side = n / 8
  const h = new Float32Array(n * n)
  const a = new Uint8Array(h.length),
    b = a.slice()
  const roof = new Float32Array(h.length),
    ref = roof.slice()
  const changes = new Uint8Array(64)
  let visited = 0,
    full = 0
  for (const [x, z] of [
    [1, 0],
    [0, -1],
    [0.39, 1],
    [1, -0.72],
    [-0.35, -1],
    [-1, 0.02],
    [0.25, -1],
    [-1, 1],
    [1, 0.98],
    [-0.8, 1],
  ]) {
    for (let i = 0; i < h.length; i++)
      h[i] =
        Math.sin((i % n) * 0.42) * 13 + Math.cos(Math.floor(i / n) * 0.16) * 18
    const sun = new T.Vector3(x, 0.16, z).normalize()
    skyline(h, a, sun, n, 4, null, roof)
    for (let k = 0; k < 38; k++) {
      changes.fill(0)
      for (let l = 0; l < 1 + (k % 4); l++) {
        const tile = (k * 29 + l * 13) % 64
        changes[tile] = 1
        const start = (tile % 8) * side + (tile >> 3) * n * side
        for (let j = 0; j < side; j++)
          for (let i = 0; i < side; i++) {
            const p = start + i + j * n
            h[p] =
              k % 5 === 1
                ? -9999
                : Math.sin(k * 0.57 + l + i * 0.2 - j * 0.34) * 22
          }
      }
      visited += skyline(h, a, sun, n, 4, null, roof, changes)
      full += skyline(h, b, sun, n, 4, null, ref)
      assert.deepEqual(roof, ref)
      assert.deepEqual(a, b)
    }
  }
  assert(visited < full * 0.4)
  console.log(
    'Incremental skyline matched 380 complete ground and spray projections,',
    visited,
    'of',
    full,
    'cells',
  )
}
