import assert from 'node:assert/strict'
import { Triangle, Vector3 } from 'three/webgpu'
import { duneGrass } from '../src/dune-grass.js'

// Test the rendered triangles, not just the source points. Every connected
// strip should have a buried root and a visible tip, including the seed heads.
for (const seed of [false, true]) {
  const geo = duneGrass(seed)
  const { position, normal, color } = geo.attributes
  assert.equal(geo.index.count / 3, seed ? 30 : 19)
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
  assert.equal(heads, seed ? 3 : 0)
  assert.equal(rooted, seed ? 9 : 11)
  geo.dispose()
}
console.log(
  'Verified connected bunchgrass blades, buried crowns, seed heads and triangle budgets',
)
