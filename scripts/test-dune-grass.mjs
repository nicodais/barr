import assert from 'node:assert/strict'
import { Triangle, Vector3 } from 'three/webgpu'
import { duneGrass } from '../src/dune-grass.js'
import { desertShrub } from '../src/desert-shrubs.js'
import { plantScale } from '../src/plant-view.js'

// Test the rendered triangles, not just the source points. Every connected
// strip should have a buried root and a visible tip, including the seed heads.
function checkPlant(geo) {
  const { position, normal, color } = geo.attributes
  assert.equal(position.count, color.count)
  assert.equal(position.count, normal.count)
  const adjacency = new Map()
  const points = []
  for (let i = 0; i < position.count; i++) {
    const p = new Vector3().fromBufferAttribute(position, i)
    points.push(p)
    assert.ok(Math.hypot(p.x, p.z) < 0.5 && p.y >= 0 && p.y <= 1)
    assert.ok(
      Math.abs(new Vector3().fromBufferAttribute(normal, i).length() - 1) <
        1e-6,
    )
    adjacency.set(i, new Set())
  }
  assert.ok(color.array.every((c) => c > 0 && c <= 1))
  for (let i = 0; i < geo.index.count; i += 3) {
    const [a, b, c] = geo.index.array.subarray(i, i + 3)
    assert.ok(new Triangle(points[a], points[b], points[c]).getArea() > 0.0001)
    adjacency.get(a).add(b).add(c)
    adjacency.get(b).add(a).add(c)
    adjacency.get(c).add(a).add(b)
  }
  let rooted = 0,
    heads = 0
  while (adjacency.size) {
    const strip = new Set([adjacency.keys().next().value])
    let root = Infinity,
      tip = 0
    for (const i of strip) {
      const p = points[i]
      if (p.y === 0) root = Math.min(root, Math.hypot(p.x, p.z))
      tip = Math.max(tip, p.y)
      for (const j of adjacency.get(i)) strip.add(j)
      adjacency.delete(i)
    }
    assert.ok(root < 0.06 && tip > 0.18)
    if (tip > 0.8) heads++
    rooted++
  }
  geo.dispose()
  return { heads, rooted }
}
for (const seed of [false, true]) {
  const geo = duneGrass(seed)
  assert.equal(geo.index.count / 3, seed ? 30 : 19)
  const { heads, rooted } = checkPlant(geo)
  assert.equal(heads, seed ? 3 : 0)
  assert.equal(rooted, seed ? 9 : 11)
}
for (const thorn of [false, true]) {
  const geo = desertShrub(thorn)
  assert.ok(geo.index.count / 3 <= 370)
  assert.ok(geo.attributes.position.count < 480)
  assert.ok(!geo.attributes.uv)
  const h = geo.boundingBox.max.y
  assert.ok(thorn ? h > 0.6 && h < 0.7 : h > 0.9 && h <= 1)
  const { rooted } = checkPlant(geo)
  assert.equal(rooted, thorn ? 11 : 9)
}
for (const grass of [true, false]) {
  for (const width of [15, 75, 125, 520]) {
    let last = 1
    for (let d = 0; d <= 200; d += 0.1) {
      const size = plantScale(width ** 2, d ** 2, grass)
      assert.ok(size >= 0 && size <= last)
      if (d <= (grass ? 8 : 15)) assert.equal(size, 1)
      assert.ok(last - size <= 0.081)
      last = size
    }
    assert.equal(last, 0)
  }
}
console.log(
  'Verified connected grass and shrubs, buried crowns, seed heads and triangle budgets',
)
