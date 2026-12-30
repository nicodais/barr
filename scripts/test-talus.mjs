import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Vector3 } from 'three/webgpu'
import { readTalus } from '../src/talus.js'

const file = (name) => readFileSync('dist/field/' + name + '.mesh')
const data = Uint8Array.from(file('talus')).buffer
const library = readTalus(data)
assert.throws(() => readTalus(data.slice(0, -2)))
assert.throws(() => readTalus(new ArrayBuffer(12)))
assert.ok(data.byteLength < 75000)

function closed(geo) {
  const { position, normal, color } = geo.attributes
  assert.equal(normal.count, position.count)
  assert.equal(color.count, position.count)
  assert.ok(normal.normalized && color.normalized)
  const v = new Vector3(),
    a = new Vector3(),
    b = new Vector3(),
    c = new Vector3()
  for (let i = 0; i < position.count; i++) {
    assert.ok(Math.abs(v.fromBufferAttribute(normal, i).length() - 1) < 0.008)
    assert.equal(color.getW(i), 1)
  }
  // Every directed edge has exactly one reverse. Reject collapsed
  // triangles and inside-out geometry after quantisation/decimation.
  const indices = geo.index.array,
    edges = new Set()
  const key = (i, j) => i * 65536 + j
  let volume = 0
  for (let k = 0; k < indices.length; k += 3) {
    const x = indices[k],
      y = indices[k + 1],
      z = indices[k + 2]
    for (const [i, j] of [
      [x, y],
      [y, z],
      [z, x],
    ]) {
      assert.ok(i < position.count && i !== j && !edges.has(key(i, j)))
      edges.add(key(i, j))
    }
    a.fromBufferAttribute(position, x)
    b.fromBufferAttribute(position, y).sub(a)
    c.fromBufferAttribute(position, z).sub(a)
    v.crossVectors(b, c)
    assert.ok(v.lengthSq() > 1e-12)
    volume += a.dot(v) / 6
  }
  assert.ok(volume > 0.02)
  for (const edge of edges)
    assert.ok(edges.has(key(edge % 65536, Math.floor(edge / 65536))))
}

let faces = 0
for (const [key, { near, far }] of Object.entries(library)) {
  closed(near)
  closed(far)
  faces += near.index.count / 3
  assert.ok(far.index.count < near.index.count / 4)
  const scan = file(key)
  const count = scan.readUInt32LE()
  const spacing = count < 600 ? 5 : 25
  for (let angle = 0; angle < 360; angle += 3) {
    const x = Math.cos((angle * Math.PI) / 180),
      z = Math.sin((angle * Math.PI) / 180)
    const extent = (geo) => {
      let s = -Infinity
      const p = geo.attributes.position
      for (let i = 0; i < p.count; i++)
        s = Math.max(s, x * p.getX(i) + z * p.getZ(i))
      return s
    }
    let hull = -Infinity
    for (let i = 0; i < count; i += spacing)
      hull = Math.max(
        hull,
        (x * scan.readInt16LE(8 + 14 * i) + z * scan.readInt16LE(12 + 14 * i)) /
          32000,
      )
    const side = extent(near)
    assert.ok(Math.abs(side - hull) < 0.05)
    assert.ok(Math.abs(side - extent(far)) < 0.04)
  }
}
assert.ok(faces < 5600)
console.log(
  'Verified eight closed sandstone meshes, horizontal hulls and distance silhouettes.',
)
