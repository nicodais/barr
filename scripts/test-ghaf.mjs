// Sample the original generator in isolation. This also checks that the
// count and layout assumptions used by the distant form match the build.
import { readFileSync } from 'node:fs'
import * as T from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { distantGhaf } from '../src/ghaf.js'
import assert from 'node:assert/strict'
const source = readFileSync('dist/game.js', 'utf8')
const section = source.slice(
  source.indexOf('function Op(){'),
  source.indexOf('var _p=', source.indexOf('function Op(){')),
)
assert.ok(section.length > 2000 && section.length < 5000)
for (const mobile of [true, false]) {
  const ghaf = Function(
    'JA',
    'vg',
    'N',
    'CA',
    'ng',
    'SI',
    'LA',
    'OA',
    'HA',
    'NI',
    'window',
    'return (' + section + ')',
  )(
    T.Group,
    T.CatmullRomCurve3,
    T.Vector3,
    T.Color,
    mergeGeometries,
    T.MeshStandardMaterial,
    T.Mesh,
    T.BufferGeometry,
    T.Float32BufferAttribute,
    T.DoubleSide,
    { Desert: { trimFoliage: mobile } },
  )
  const group = ghaf()
  const [bark, leaves] = group.children
  bark.geometry = bark.geometry.toNonIndexed()
  const [trunk, crown] = distantGhaf(group, { x: 0, z: 0 })
  const old =
    (bark.geometry.attributes.position.count +
      leaves.geometry.attributes.position.count) /
    3
  const far = (trunk.geometry.index.count + crown.geometry.index.count) / 3
  assert.equal(old, mobile ? 190788 : 325188)
  assert.ok(far < old * 0.11)
  for (const [detail, lod] of [
    [bark, trunk],
    [leaves, crown],
  ]) {
    const g = lod.geometry
    assert(g.index.array.every((v) => v < g.attributes.position.count))
    for (const a of Object.values(g.attributes))
      assert(a.array.every(Number.isFinite))
    const p = g.attributes.position
    detail.geometry.computeBoundingBox()
    g.computeBoundingBox()
    for (const k of ['min', 'max'])
      assert.ok(
        g.boundingBox[k].distanceTo(detail.geometry.boundingBox[k]) < 0.14,
      )
    const a = new T.Vector3(),
      b = a.clone(),
      c = b.clone()
    for (let i = 0; i < g.index.count; i += 3) {
      a.fromBufferAttribute(p, g.index.array[i])
      b.fromBufferAttribute(p, g.index.array[i + 1])
      c.fromBufferAttribute(p, g.index.array[i + 2])
      assert.ok(b.sub(a).cross(c.sub(a)).lengthSq() > 0)
    }
  }
  const v = new T.Vector3()
  for (const [dist, far] of [
    [12, false],
    [55, false],
    [66, true],
    [53, true],
    [48, false],
    [450, true],
  ]) {
    group.chooseDetail(v.set(0, 5, dist))
    assert.deepEqual(
      [bark, leaves, trunk, crown].map((o) => o.visible),
      [!far, !far, far, far],
    )
  }
  console.log(
    mobile ? 'Phone' : 'Desktop',
    'ghaf',
    old,
    'to',
    far,
    'triangles at distance',
  )
}
