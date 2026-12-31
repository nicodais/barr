import assert from 'node:assert/strict'
import {
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  InstancedMesh,
  Group,
  Mesh,
  MeshStandardMaterial,
  BoxGeometry,
  FrontSide,
  Vector3,
  Vector4,
  Texture,
} from 'three/webgpu'
import { batchLandmark, packSurface } from '../src/landmark-batch.js'
import { orderFaces, faceCount, chaseFaces } from '../src/chase-faces.js'
import { contactView } from '../src/contact-view.js'
import { Box3, PerspectiveCamera, Matrix4, Frustum } from 'three/webgpu'
import { combine, packSand, packedMaps } from '../src/sand-channels.js'
import { sandAlias } from '../src/native-sand.js'
import { sameTiles } from '../src/approach.js'
import { terrainCut } from '../src/terrain-cut.js'
import { fieldMaterial } from '../src/finishes.js'
import { surveyTint } from '../src/visibility.js'

// GL may share an executable across scatter finishes only as long as
// their source is identical. A wall uses a distinct triplanar path.
function program(id) {
  const mat = fieldMaterial(
    { terrain: { sand: {} } },
    new MeshStandardMaterial(),
    id,
  )
  const shader = {
    uniforms: {},
    vertexShader: '#include <worldpos_vertex>',
    fragmentShader:
      '#include <map_fragment>\n#include <normal_fragment_maps>\n#include <color_fragment>',
  }
  mat.onBeforeCompile(shader)
  assert.equal(mat.userData.fieldSurface, id)
  return [mat.customProgramCacheKey(), shader]
}
const scatter = program('shale')
for (const id of ['scree', 'grass', 'seed', 'brush', 'thorn'])
  assert.deepEqual(program(id), scatter)
assert.notEqual(program('wall')[0], scatter[0])
assert.notEqual(program('wall')[1].fragmentShader, scatter[1].fragmentShader)
const fieldMesh = new InstancedMesh(
  new BoxGeometry(),
  new MeshStandardMaterial(),
  128,
)
fieldMesh.count = 3
surveyTint(fieldMesh)
const white = fieldMesh.instanceColor
assert(white.isInstancedBufferAttribute)
assert.deepEqual(white.array, new Float32Array([1, 1, 1]))
assert.equal(white.meshPerAttribute, 128)
fieldMesh.instanceColor = white.clone()
fieldMesh.instanceColor.setX(0, 0.5)
surveyTint(fieldMesh)
assert.equal(fieldMesh.instanceColor.getX(0), 0.5)

// Preserve winding, transformed normals, UV seams, material boundaries
// and all visible surfaces, including instances of the same source mesh.
const root = new Group(),
  tex = new Texture()
const stone = new MeshStandardMaterial()
stone.customProgramCacheKey = () => 'site-stone'
const sign = new MeshStandardMaterial({ map: tex, side: FrontSide })
const shape = new BoxGeometry(4, 2, 3, 12, 18, 12)
const pieces = [
  new Mesh(shape, stone),
  new Mesh(shape.toNonIndexed(), stone),
  new Mesh(shape, sign),
]
root.position.set(500, 33, -106)
root.rotation.y = 0.64
for (const [i, mesh] of pieces.entries()) {
  mesh.position.set(i * 3, i * 0.1, -i)
  mesh.rotation.y = i * 0.4
  mesh.scale.set(0.4, 1.1, 1.7)
  root.add(mesh)
}
const batch = batchLandmark(root, 'watchtower')
assert.equal(batch.children.length, 2)
const [wall, placard] = batch.children
assert(!wall.geometry.attributes.uv)
assert(placard.geometry.attributes.uv)
assert(!placard.geometry.attributes.color)
packSurface(wall.geometry)
assert.equal(wall.geometry.attributes.normal.array.constructor, Int16Array)
assert.equal(wall.geometry.attributes.color.array.constructor, Uint16Array)
assert(wall.geometry.attributes.color.array.every((v) => v === 65535))
assert.equal(shape.attributes.normal.itemSize, 3)
let offset = 0
for (const mesh of pieces) {
  const geo = mesh.material === stone ? wall.geometry : placard.geometry
  if (mesh.material === sign) offset = 0
  const raw = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld)
  const count = raw.index?.count ?? raw.attributes.position.count
  const a = new Vector3(),
    b = new Vector3()
  for (let i = 0; i < count; i++) {
    const j = raw.index ? raw.index.getX(i) : i
    const k = geo.index.getX(i + offset)
    assert(
      a
        .fromBufferAttribute(raw.attributes.position, j)
        .equals(b.fromBufferAttribute(geo.attributes.position, k)),
    )
    assert(
      a
        .fromBufferAttribute(raw.attributes.normal, j)
        .distanceTo(b.fromBufferAttribute(geo.attributes.normal, k)) < 0.000028,
    )
    if (mesh.material === sign)
      assert.equal(raw.attributes.uv.getX(j), geo.attributes.uv.getX(k))
  }
  offset += count
}
const hdr = wall.geometry.clone()
const colors = new Float32Array(hdr.attributes.position.count * 3).fill(1.5)
hdr.setAttribute('color', new BufferAttribute(colors, 3))
packSurface(hdr)
assert.equal(hdr.attributes.color.array, colors)
const flag = new BoxGeometry()
const normals = flag.attributes.normal.setUsage(DynamicDrawUsage)
flag.setAttribute(
  'color',
  new BufferAttribute(new Float32Array(normals.count * 3).fill(0.81), 3),
)
packSurface(flag)
assert.equal(flag.attributes.normal, normals)
assert.equal(flag.attributes.color.itemSize, 4)
assert.equal(flag.attributes.color.getW(0), 1)
assert(Math.abs(flag.attributes.color.getX(1) - 0.81) < 0.00001)

// Exercise shared canonical indices, seam faces, a moving footprint
// across two neighbours, recording playback, and reuse at a new location.
const n = 32,
  idx = []
for (let i = 0; i < n; i++)
  for (let j = 0; j < n; j++) {
    const a = i * (n + 1) + j
    idx.push(a, a + 1, a + n + 2, a, a + n + 2, a + n + 1)
  }
idx.push(0, 1, 2)
const data = new Uint16Array(idx),
  box = new Vector4(-12, 15, 24, 1)
function tile(base) {
  const geometry = new BufferGeometry()
  const pos = new Float32Array((n + 1) ** 2 * 3)
  for (let i = 0; i <= n; i++)
    for (let j = 0; j <= n; j++) {
      const k = 3 * (i * (n + 1) + j)
      pos[k] = base + i * 2
      pos[k + 2] = j * 2
    }
  geometry.setAttribute('position', new BufferAttribute(pos, 3))
  geometry.setIndex(new BufferAttribute(data, 1))
  geometry.userData.resolution = n
  return { mesh: { geometry } }
}
const chunks = [tile(-64), tile(0), tile(64)]
const terrain = {
  revision: 1,
  chunks,
  sand: { uPatchArea: { value: box } },
  surface: { mesh: { visible: true } },
}
const trim = terrainCut(terrain)
function probe() {
  const count = trim()
  let expected = 0
  for (const {
    mesh: { geometry: g },
  } of chunks) {
    const reference = []
    for (let i = 0; i < idx.length - 3; i += 6) {
      const inside =
        box.w &&
        terrain.surface.mesh.visible &&
        idx.slice(i, i + 6).every((k) => {
          const p = g.attributes.position
          return (
            Math.max(Math.abs(p.getX(k) - box.x), Math.abs(p.getZ(k) - box.y)) <
            box.z - 0.35
          )
        })
      if (inside) expected += 2
      else reference.push(...idx.slice(i, i + 6))
    }
    reference.push(0, 1, 2)
    assert.deepEqual(
      Array.from(g.index.array.subarray(0, g.drawRange.count)),
      reference,
    )
  }
  assert.equal(count, expected)
  assert.deepEqual(Array.from(data), idx)
  const versions = chunks.map((c) => c.mesh.geometry.index.version)
  assert.equal(trim(), expected)
  terrain.revision++
  assert.equal(trim(), expected)
  assert.deepEqual(
    chunks.map((c) => c.mesh.geometry.index.version),
    versions,
  )
}
probe()
for (let i = -4; i < 13; i++) {
  box.x = 8 * i
  box.y = (i + 4) * 3
  probe()
}
const moved = chunks[2].mesh.geometry
moved.translate(512, 2, 0)
terrain.revision++
probe()
box.x = 2
probe()
box.w = 0
probe()
box.w = 1
probe()
terrain.surface.mesh.visible = false
probe()

// Sweep around a tilted, off-centre panel. Every skipped face must point
// away even for eyes just inside a bin edge or far behind the car.
{
  const g = new BoxGeometry(2, 1.5, 5, 9, 8, 11)
    .rotateX(0.24)
    .rotateY(0.11)
    .translate(0.3, 0.5, -0.8)
  const ids = g.index.array,
    p = g.attributes.position
  const original = ids.slice()
  const ends = orderFaces(g)
  const a = new Vector3(),
    b = new Vector3(),
    n = new Vector3()
  const difference = new Vector3(),
    eye = new Vector3()
  assert(ends && faceCount(ends, new Vector3(0, 3, -8)) < ids.length * 0.8)
  const canonical = (indices) => {
    const tris = []
    for (let i = 0; i < indices.length; i += 3)
      tris.push(indices.subarray(i, i + 3).join('/'))
    return tris.sort()
  }
  assert.deepEqual(canonical(ids), canonical(original))
  for (const k of [-6, 0, 3.999, 4, 6, 14, 317]) {
    for (let j = -16; j <= 16; j++) {
      for (let h = -16; h <= 16; h++) {
        eye.set((k * j) / 16, k * (0.36 + h / 16), -k)
        const drawn = faceCount(ends, eye)
        if (k < 4) assert.equal(drawn, ids.length)
        for (let i = drawn; i < ids.length; i += 3) {
          a.fromBufferAttribute(p, ids[i])
          b.fromBufferAttribute(p, ids[i + 1]).sub(a)
          n.fromBufferAttribute(p, ids[i + 2]).sub(a)
          assert(b.cross(n).dot(difference.subVectors(eye, a)) < 0)
        }
      }
    }
  }
  const frame = new Group(),
    mount = new Group()
  const shared = g.clone()
  g.clearGroups()
  shared.clearGroups()
  const view = { root: new Group().add(mount.add(frame)) }
  frame.add(
    new Mesh(g, stone),
    new Mesh(shared, stone),
    new Mesh(shared, stone),
  )
  frame.position.set(9, 6, 3)
  frame.rotation.y = 0.6
  view.root.updateMatrixWorld()
  chaseFaces(view)
  view.chaseFaces({ position: frame.localToWorld(eye.set(0, 3, -8)) })
  assert(g.drawRange.count < ids.length)
  assert.equal(shared.drawRange.count, Infinity)
  view.chaseFaces(null)
  assert.equal(g.drawRange.count, Infinity)
}

// Keep normal XY and colour RGB intact, calculate grit in linear light,
// and copy the roughness scan as data (independent of alpha).
{
  const pixels = Uint8Array.from([1, 2, 3, 255, 4, 5, 6, 255])
  const rough = Uint8Array.from([6, 6, 6, 255, 182, 182, 182, 255])
  assert.deepEqual(
    [...combine(pixels.slice(), rough)],
    [1, 2, 3, 6, 4, 5, 6, 182],
  )
  const pigment = Uint8Array.from([128, 128, 128, 255, 255, 255, 255, 255])
  assert.deepEqual(
    [...combine(pixels, rough, pigment)],
    [1, 2, 55, 6, 4, 5, 255, 182],
  )
  assert.equal(packSand([new Texture()]), undefined)
}

// A phone without block compression must use one pigment/grit pair even
// for the mud on the car. Keep all the originals if either layer fails.
{
  const originals = Array.from(
    { length: 6 },
    (_, i) =>
      new Texture({ width: 1, height: 1, bytes: [128, 128, 128, 255], i }),
  )
  const unrelated = new Texture()
  const cache = new Map(originals.map((map, i) => [i, map]))
  cache.set('other', unrelated)
  const current = { document: globalThis.document, window: globalThis.window }
  let fail = true
  try {
    globalThis.document = {
      createElement: () => ({
        getContext: () => ({
          setTransform() {},
          drawImage(source) {
            this.source = source
          },
          getImageData() {
            if (fail && this.source.i === 2) throw Error('Canvas read blocked')
            return { data: Uint8ClampedArray.from(this.source.bytes) }
          },
        }),
      }),
    }
    globalThis.window = { Desert: {} }
    assert.equal(packSand(originals, cache), undefined)
    assert.equal(cache.size, 7)
    assert.equal(sandAlias('dense_sand', 'color'), undefined)
    fail = false
    const pair = packSand(originals, cache)
    assert.deepEqual([...cache.keys()], [1, 'other'])
    assert.equal(cache.get(1), originals[1])
    assert.equal(cache.get('other'), unrelated)
    assert.deepEqual([...pair.fine.image.data], [128, 128, 55, 128])
    for (const format of [undefined, 'astc']) {
      const channels = { ...pair, format }
      window.Desert.sandChannels = channels
      const maps = packedMaps(channels, originals[1])
      assert.equal(maps.pigment, 'b')
      assert.equal(maps.combined, true)
      assert.equal(new Set(maps).size, 3)
      assert.equal(sandAlias('aerial_beach_01', 'color'), maps[0])
      assert.equal(sandAlias('aerial_beach_01', 'normal'), undefined)
      assert.equal(maps[1], originals[1])
      assert.equal(sandAlias('dense_sand', 'color'), maps[2])
      assert.equal(sandAlias('dense_sand', 'normal'), maps[3])
      assert.equal(sandAlias('aerial_beach_01', 'roughness'), maps[4])
      assert.equal(sandAlias('dense_sand', 'roughness'), maps[5])
      assert.equal(sandAlias('rock_wall_08', 'color'), undefined)
    }
  } finally {
    for (const [key, value] of Object.entries(current))
      if (value === undefined) delete globalThis[key]
      else globalThis[key] = value
  }
}

// Compare the cached decisions against a full pass at every point along
// a winding drive. Include crossings at negative coordinates, stationary
// frames, turning back across an eviction boundary, quality and resets.
{
  const t = { pending: [], chunks: new Map() }
  let saved,
    hits = 0
  const profile = { viewDistance: 448, lodDistances: [120, 226, 334] }
  const state = (x, z) => {
    const { viewDistance: far, lodDistances: lod } = t.profile
    const cx = Math.floor(x / 128),
      cz = Math.floor(z / 128)
    const list = [cx, cz]
    const key = (i, j) => i * 1000 + j
    for (let i = cx - 6; i <= cx + 6; i++)
      for (let j = cz - 6; j <= cz + 6; j++) {
        const distance = Math.hypot(i * 128 + 64 - x, j * 128 + 64 - z)
        if (distance <= far) {
          t.chunks.set(key(i, j), { cx: i, cz: j })
          list.push(key(i, j), lod.filter((d) => distance >= d).length)
        }
        if (distance > far + 160) t.chunks.delete(key(i, j))
      }
    return [...list, 'held', ...t.chunks.keys()].join(',')
  }
  t.profile = profile
  for (let frame = 0; frame < 2600; frame++) {
    const x = Math.sin(frame / 430) * 398 + 10,
      z = frame * 0.63 - 835
    if (frame === 350)
      t.profile = { viewDistance: 512, lodDistances: [140, 260, 391] }
    if (frame === 1250) t.profile = profile
    if (frame === 2020) t.chunks.clear()
    const same = sameTiles(t, x, z, 160)
    const now = state(x, z)
    if (same) {
      hits++
      assert.equal(now, saved)
    }
    saved = now
  }
  assert(hits > 800)
  // Keep uploads nearest-first through a move that is too small to
  // change the set of tiles. A tie falls back to original scan order.
  t.coverage = null
  const x = 64,
    z = 64
  state(x, z)
  assert(!sameTiles(t, x, z, 160))
  t.pending.push({ cx: 1, cz: 0 }, { cx: 0, cz: 1 }, { cx: -1, cz: 0 })
  assert(sameTiles(t, x, z, 160))
  assert.deepEqual(
    t.pending.map((c) => c.cx),
    [-1, 0, 1],
  )
  assert(sameTiles(t, x + 0.001, z, 160))
  assert.deepEqual(
    t.pending.map((c) => c.cx),
    [1, 0, -1],
  )
  assert.equal(t.focusX, x + 0.001)
  t.pending.length = 0
  t.pending.push({})
  assert(!sameTiles(t, t.coverage.x, t.coverage.z, 160))
  console.log(
    'Skipped ' +
      hits +
      ' of 2600 terrain scans with identical tiles and physics boundaries.',
  )
}
console.log(
  'Verified packed surfaces, track seams, panel culling and terrain recycling.',
)

// Verify partial uploads by maintaining a simulated GPU mirror. Sweep both
// portrait and landscape cameras and recycle the patch under the camera.
for (const n of [32, 144]) {
  const stride = n + 1,
    geo = new BufferGeometry()
  const p = new BufferAttribute(new Float32Array(3 * stride ** 2), 3)
  const ids = []
  for (let x = 0; x <= n; x++)
    for (let z = 0; z <= n; z++) {
      const a = x * stride + z
      p.setXYZ(
        a,
        (x / n) * 32 - 16,
        Math.sin((13.44 * x) / n) * 2 + Math.cos((16.32 * z) / n) * 3,
        (z / n) * 32 - 16,
      )
      if (x < n && z < n)
        ids.push(a, a + 1, a + 1 + stride, a, a + 1 + stride, a + stride)
    }
  geo.setAttribute('position', p)
  geo.setIndex(ids)
  const c = new PerspectiveCamera(60, 2, 0.1, 500)
  const frustum = new Frustum(),
    pv = new Matrix4()
  const clip = contactView(new Mesh(geo, stone)),
    index = geo.index
  const box = new Box3(),
    v = new Vector3()
  let mirror = index.array.slice()
  const expected = ids.slice().sort((a, b) => a - b)
  let peak = 0
  for (let i = 0; i < 96; i++) {
    if (i === 24) {
      index.array = Uint32Array.from(index.array)
      mirror = index.array.slice()
    }
    if (i === 48) {
      for (let j = 0; j < p.count; j++) p.setX(j, p.getX(j) + 8)
      p.needsUpdate = true
    }
    c.aspect = i < 48 ? 2 : 0.47
    c.position.set(Math.sin(i * 0.1) * 9, (i % 3) + 3, Math.cos(i * 0.1) * 9)
    c.lookAt(0, 0, 0)
    c.updateProjectionMatrix()
    c.updateMatrixWorld()
    frustum.setFromProjectionMatrix(
      pv.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse),
    )
    const removed = clip(frustum)
    peak = Math.max(peak, removed)
    assert.equal(ids.length - geo.drawRange.count, 3 * removed)
    const version = index.version
    clip(frustum)
    assert.equal(index.version, version)
    assert(index.updateRanges.length <= 6)
    let end = 0
    for (const { start, count } of index.updateRanges) {
      assert(start >= end && count > 0 && start + count <= index.count)
      end = start + count
    }
    if (i % 4 === 0) {
      for (const { start, count } of index.updateRanges)
        mirror.set(index.array.subarray(start, start + count), start)
      const count = geo.drawRange.count
      assert.deepEqual(
        mirror.subarray(0, count),
        index.array.subarray(0, count),
      )
      index.clearUpdateRanges()
      // The parts beyond drawRange can stay on the CPU until needed.
      assert.deepEqual(
        [...index.array].sort((a, b) => a - b),
        expected,
      )
    }
    for (let j = geo.drawRange.count; j < ids.length; j += 3) {
      box.makeEmpty()
      for (let k = 0; k < 3; k++)
        box.expandByPoint(v.fromBufferAttribute(p, index.array[j + k]))
      box.min.y -= 0.122
      box.max.y += 0.213
      assert(!frustum.intersectsBox(box))
    }
  }
  assert(peak > n * n)
  clip(null)
  assert.equal(geo.drawRange.count, Infinity)
  for (const { start, count } of index.updateRanges)
    mirror.set(index.array.subarray(start, start + count), start)
  assert.deepEqual(
    mirror,
    index.array,
    'unculled draw restores every deferred block',
  )
  console.log(
    'Verified conservative contact patch culling and partial index uploads over 96 camera views.',
  )
}
