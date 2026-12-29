import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import { floorOf } from '../src/expedition-art-mesh.js'
import { circuits, droop, planIndustrial } from '../src/industrial-layout.js'
import { site } from '../src/sites.js'
import { discoveries } from '../src/finds.js'
import { discoveryInfo } from '../src/discovery.js'
import { stonePool, uploadPrefix } from '../src/scatter-lod.js'

// Use the same layout as the map and collision adapter.
const source = readFileSync('base/game.js', 'utf8')
const first = source.indexOf('gG=[{')
assert(first > 0)
const palms = Function(
  'return ' + source.slice(first + 3, source.indexOf(']', first) + 1),
)()
const start = source.indexOf('function sC(C,A,I,g,i,B,Q=0)')
const end = source.indexOf('function Af()', start)
const valves = source.match(/Xp=(\[\[.*?\]\]);/)[1]
assert.ok(start > 0 && end > start && end - start < 5000)
const shapes = Function(
  'gG',
  'Xp',
  source.slice(start, end) + 'return $F',
)(palms, Function('return ' + valves)())
const material = (color) => new T.MeshStandardMaterial({ color })
const ground = (x, z) => 0.22 * x + 0.03 * z + 1.2 * Math.cos(0.42 * z)
const pos = { x: 127.4, z: -31.05 }
const variants = {
  famousdune: ['fossilrock', 'badayer', 'lahbab'],
  majlis: ['lahbab'],
  watchtower: ['lahbab'],
  pylons: ['lahbab'],
  oasis: ['badayer'],
}
let bytes = 0
for (const id of [
  'falaj',
  'tomb',
  'fossilbed',
  'watchtower',
  'teastand',
  'majlis',
  'coffeehearth',
  'cameltrack',
  'falconry',
  'famousdune',
  'ghaf',
  'oasis',
  'oilwell',
  'pylons',
]) {
  // Check each regional variant. The licence, attribution and actual
  // photograph must stay with the site when the label changes language.
  const credits = { credit: 'photographer', license: 'CC BY', photo: id }
  const entry = Object.freeze({ id, info: Object.freeze(credits) })
  const texts = new Set()
  for (const region of ['liwa', ...(variants[id] || [])]) {
    const localized = discoveryInfo(entry, region)
    const { title, body, photoAlt, ...source } = localized.info
    assert.deepEqual(source, credits)
    for (const text of [title, body, photoAlt])
      assert.match(text, /\p{Script=Arabic}/u, id + ' ' + region)
    assert(!texts.has(body), id + ' ' + region)
    texts.add(body)
  }
  const initial = bytes
  const group = site({ id, ...pos }, ground, material, palms, true, shapes)
  assert.equal(group.name, id)
  const { landmarkBounds: b, sunShapes } = group.userData
  assert(b.radius > 0 && b.radius < 130, id)
  assert(
    sunShapes.length &&
      sunShapes.every(
        (a) =>
          a.length === 7 &&
          a.every(Number.isFinite) &&
          a[2] > 0 &&
          a[3] >= a[4],
      ),
    id,
  )
  let triangles = 0
  assert(group.children.length && group.children.length <= 8, id)
  group.updateMatrixWorld(true)
  group.traverse((o) => {
    if (!o.isMesh) return
    const g = o.geometry
    const count = g.attributes.position.count
    assert(g.index?.array.every((i) => i < count) ?? true, id)
    for (const attr of Object.values(g.attributes)) {
      assert.equal(attr.count, count, id)
      assert(attr.array.every(Number.isFinite), id)
      bytes += attr.array.byteLength
    }
    bytes += g.index?.array.byteLength ?? 0
    triangles += (g.index?.count ?? count) / 3
    const p = g.attributes.position
    // Every stone triangle must clear the trunks at their original
    // contact positions. Project onto the horizontal plane, including
    // stones seated below ground and the full thickness of each cap.
    if (id === 'oasis' && o.name === 'Windworn limestone') {
      const tri = new T.Triangle()
      const near = new T.Vector3()
      const roots = palms.map(
        ({ x, z }) => new T.Vector3(pos.x + x, 0, pos.z + z),
      )
      for (let j = 0; j < g.index.count; j += 3) {
        tri.setFromAttributeAndIndices(
          p,
          g.index.getX(j),
          g.index.getX(j + 1),
          g.index.getX(j + 2),
        )
        tri.a.y = tri.b.y = tri.c.y = 0
        if (tri.getArea() < 1e-7) continue
        for (const root of roots) {
          tri.closestPointToPoint(root, near)
          assert(
            near.distanceTo(root) > 0.37,
            'Oasis masonry intersecting a palm',
          )
        }
      }
    }
    const v = new T.Vector3()
    for (let i = 0; i < count; i++)
      assert(
        b.containsPoint(
          v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld),
        ),
        id,
      )
  })
  assert(triangles > 200 && triangles < 25000, id + ' ' + triangles)
  const installation = id === 'pylons' || id === 'oilwell'
  if (installation) {
    assert(
      bytes - initial < 540 * 1024,
      id + ' exceeds its geometry memory budget',
    )
    assert(group.children.every((m) => m.material.map?.image.width === 128))
    for (const m of group.children) {
      const center = m.geometry.boundingSphere.center
      group.chooseDetail(center)
      assert(m.visible)
    }
    assert(
      triangles < (id === 'oilwell' ? 10808 : 12840),
      id + ' exceeds original triangle budget',
    )
    assert.equal(new Set(group.children.map((m) => m.material)).size, 1)
    group.chooseDetail(new T.Vector3(1000, 10, 1000))
    group.chooseDetail(b.center)
  }
  const before = group.children.map((o) => o.visible)
  group.chooseDetail?.(new T.Vector3(1000, 10, 1000))
  if (id === 'watchtower' || installation)
    assert.equal(group.children.filter((o) => o.visible).length, 1)
  group.chooseDetail?.(b.center)
  assert.deepEqual(
    group.children.map((o) => o.visible),
    before,
    id,
  )
}
assert(bytes < 8 * 1024 ** 2, 'site geometry ' + bytes)
assert.equal(site({ id: 'ghaf', ...pos }, ground, material, palms, false), null)
// On an inclined slip face the four pads sit at different levels.
// The live layout and the collider survey use exactly this triangulated floor.
for (const slope of [-0.68, 0, 0.67]) {
  const floor = floorOf({
    groundAt: (x, z) => slope * x + 0.12 * z + 2 * Math.sin(0.23 * z),
  })
  const p = planIndustrial({ id: 'pylons', ...pos }, floor, shapes('pylons'))
  assert.equal(p.length, 5)
  for (const [i, s] of p.entries()) {
    const { feet, f } = s
    assert.equal(feet.length, 4)
    assert.ok(s.hull.every(Number.isFinite))
    for (const foot of feet)
      for (const a of [-0.35, 0, 0.35])
        for (const b of [-0.35, 0, 0.35]) {
          const height = f.ground(foot.x + a, foot.z + b)
          assert.ok(height < foot.top && height > foot.bottom)
        }
    if (!i) continue
    const prev = p[i - 1]
    for (const sign of [-1, 1])
      for (const [offset, h] of circuits) {
        const a = prev.f(sign * offset, prev.rise + h - 1, 0),
          b = f(sign * offset, s.rise + h - 1, 0)
        assert.ok(Math.abs(Math.hypot(a[0] - b[0], a[2] - b[2]) - 34) < 1e-6)
        const q = prev.f(sign * offset, 0, 34)
        assert.ok(
          Math.hypot(q[0] - b[0], q[2] - b[2]) < 1e-6,
          'Conductor does not meet insulator',
        )
        for (let j = 0; j <= 170; j++) {
          const t = j / 170
          const height = a[1] + t * (b[1] - a[1]) - droop(t)
          assert.ok(
            height - floor(a[0] + t * (b[0] - a[0]), a[2] + t * (b[2] - a[2])) >
              6,
          )
        }
      }
  }
}
const [a, b] = discoveries(
  [0, 91].map((x) => ({ x, z: 0, rot: 0, kind: 'tyre' })),
  ground,
).children
assert.equal(a.children[0].geometry, b.children[0].geometry)
b.chooseDetail(a.position, 320)
assert(b.children.at(-1).visible && !a.children.at(-1).visible)
b.chooseDetail(b.position, 320)
assert(b.children[0].visible && !b.children.at(-1).visible)

const mesh = new T.InstancedMesh(
  new T.IcosahedronGeometry(1, 3),
  material(0xeeeeee),
  5,
)
mesh.geometry.computeBoundingSphere()
mesh.distantRock = new T.IcosahedronGeometry(1, 0)
mesh.setMatrixAt(3, new T.Matrix4().makeTranslation(11, 0, 200))
const pool = stonePool(mesh)
const group = new T.Group()
group.add(mesh, pool.far)
const original = mesh.instanceMatrix.array.slice()
pool.begin()
assert.equal(pool.select(0, 8 ** 2, 0.01, 320), false)
assert.equal(pool.select(3, 200 ** 2, 1, 320), true)
assert.equal(pool.select(1, 80 ** 2, 16, 320), false)
pool.submit()
assert.equal(pool.far.count, 1)
assert.equal(pool.far.instanceMatrix.array[12], 11)
assert.equal(pool.far.visible, true)
assert.deepEqual(mesh.instanceMatrix.array, original)
const matrix = pool.far.instanceMatrix
uploadPrefix(matrix, 3)
uploadPrefix(matrix, 1)
assert.deepEqual(matrix.updateRanges, [{ start: 0, count: 16 }])
pool.restore()
assert.equal(pool.far.visible, false)
assert.equal(pool.far.count, 0)
mesh.geometry.dispose()
assert.equal(pool.far.parent, null)
console.log(
  'Landmark geometry, shadow data, slope fitting, discovery and scatter LOD passed',
)
