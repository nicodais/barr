import assert from 'node:assert/strict'
import { BufferGeometry, BufferAttribute } from 'three/webgpu'
import { lastingTrails } from '../src/trails.js'
const N = 12,
  geo = new BufferGeometry()
const attribute = (n, k) => new BufferAttribute(new Float32Array(n * k), k)
geo.setAttribute('position', attribute(N * 4, 3))
geo.setAttribute('aAlpha', attribute(N * 4, 1))
geo.setAttribute('aTrack', attribute(N * 4, 2))
geo.setIndex(new BufferAttribute(new Uint32Array((N - 1) * 12), 1))
const t = {
  geometry: geo,
  positions: geo.attributes.position.array,
  indices: geo.index.array,
  material: {
    uniforms: {},
    vertexShader: 'vAlpha = aAlpha;',
    fragmentShader: '',
  },
  clear() {
    this.segments = [[], []]
    this.headNext = [true, true]
    this.distances = [0, 0]
  },
}
const g = { tracks: t, settings: { vehicle: { body: 'wagon' } }, vehicle: {} }
lastingTrails(g)
assert.ok(t.material.vertexShader.includes('uTrailTime'))
const a = geo.attributes.position,
  idx = geo.index,
  birth = geo.attributes.aAlpha
const wheel = {
  normalX: 0,
  normalY: 1,
  normalZ: 0,
  contactX: 0,
  contactY: 0,
  contactZ: 0,
}
const prev = { x: 0, z: 0 }
for (let i = 0; i < 4096; i++) {
  for (let side = 0; side < 2; side++) {
    const x = side ? 1 : -1
    const z = i + side * 20
    if (i % 41 === 0) t.headNext[side] = true
    wheel.contactX = prev.x = x
    wheel.contactZ = z
    prev.z = z - 1
    t.pushSegment(side, wheel, prev)
    wheel.contactZ = z + 0.1
    prev.z = z
    if (i % 41 !== 0) t.pushSegment(side, wheel, prev, true)
  }
  t.ageAndUpload(1 / 30)
  assert.ok(geo.drawRange.count <= 12 * (N - 1))
  for (let k = 0; k < geo.drawRange.count; k += 6) {
    const v = idx.array[k],
      p = idx.array[k + 2]
    if (v === p) continue
    assert.ok(v < N * 4 && p < N * 4 && v % 2 === 0 && p % 2 === 0)
    assert.equal(a.getX(v), a.getX(p))
    const delta = a.getZ(p) - a.getZ(v)
    assert.ok(delta > 0.8 && delta < 1.2)
    assert.equal(
      Math.floor((a.getZ(v) - (a.getX(v) > 0 ? 20 : 0)) / 41),
      Math.floor((a.getZ(p) - (a.getX(p) > 0 ? 20 : 0)) / 41),
    )
    assert.ok(birth.getX(v) < birth.getX(p))
  }
  for (const attr of [idx, ...Object.values(geo.attributes)]) {
    assert.ok(attr.updateRanges.length <= 8)
    if (i % 19 < 11) attr.clearUpdateRanges()
  }
}
assert.equal(idx.version, 1 + 2 * (4096 - 1))
const versions = [a.version, idx.version, birth.version]
for (let i = 0; i < 120; i++) t.ageAndUpload(0.05)
assert.deepEqual([a.version, idx.version, birth.version], versions)
assert.ok(t.indexCount > 0)
t.ageAndUpload(210)
assert.equal(geo.drawRange.count, 0)
assert.ok(idx.array.every((v) => v === 0))
console.log(
  'Trail rings · 8,192 segments, extensions, 200 breaks, bounded uploads, stationary and cleared',
)
