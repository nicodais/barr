import assert from 'node:assert/strict'
import { Vector3 } from 'three/webgpu'
import { forge } from '../src/forge.js'
for (const style of ['alloy', 'steel', 'beadlock']) {
  const radius = { steel: 0.217, alloy: 0.258, beadlock: 0.228 }[style]
  for (const distant of [false, true]) {
    const geometry = forge(style, distant)
    const { position: p, normal: n, color: c } = geometry.attributes
    assert.equal(p.count, c.count)
    assert.equal(p.count, n.count)
    assert.ok(geometry.index.count / 3 < (distant ? 1600 : 7000))
    const a = new Vector3(),
      b = new Vector3(),
      d = new Vector3(),
      face = new Vector3()
    const ids = geometry.index.array
    for (let i = 0; i < ids.length; i += 3) {
      a.fromBufferAttribute(p, ids[i])
      b.fromBufferAttribute(p, ids[i + 1])
      d.fromBufferAttribute(p, ids[i + 2])
      face.fromBufferAttribute(n, ids[i])
      const geometric = b.sub(a).cross(d.sub(a))
      assert.ok(geometric.length() > 5e-8, style + ' degenerate face ' + i)
      assert.ok(geometric.normalize().dot(face) > 0.78, style + ' normal ' + i)
    }
    let left = 0,
      right = 0,
      rotor = 0
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        r = Math.hypot(p.getY(i), p.getZ(i))
      assert.ok(Math.abs(x) <= 0.171 && r < radius + 0.01)
      if (x < 0) left++
      if (x > 0) right++
      if (r > 0.098 && r < 0.155) {
        // Only the rotor itself may cross this clearance.
        if (Math.abs(x) < 0.02) rotor++
        else assert.ok(Math.abs(x) > 0.069)
      }
      assert.ok(Math.abs(a.fromBufferAttribute(n, i).length() - 1) < 1e-5)
    }
    assert.equal(left, right)
    assert.ok(rotor > 16)
  }
}
console.log(
  'Three rim styles at both resolutions, outward normals, mirrored hubs, disc clearance and budgets passed.',
)
