import assert from 'node:assert/strict'
import fs from 'node:fs'
import { Object3D, Vector3, Quaternion } from 'three/webgpu'
import {
  Trace,
  readTrace,
  motion,
  timeLoss,
  pacerGeometry,
} from '../src/pacers.js'
import { massif } from '../src/massif.js'

const bytes = Uint8Array.from(fs.readFileSync('assets/field/pacers.mesh'))
for (const id of ['wagon', 'buggy', 'pickup', 'moto']) {
  const g = pacerGeometry(bytes.buffer, id)
  const p = g.getAttribute('position')
  g.computeBoundingBox()
  const box = g.boundingBox
  assert(p.count <= 2600 && g.index.count <= 14100)
  assert.ok(g.index.array.every((i) => i < p.count))
  assert(box.min.y < -0.6 && box.max.y > 0.3)
  assert(box.max.z > 1 && box.min.z < -0.88)
  assert(Math.abs(box.max.x + box.min.x) < 0.32)
  console.log(
    id,
    g.index.count / 3,
    box
      .getSize(new Vector3())
      .toArray()
      .map((x) => x.toFixed(2)),
  )
}
const store = new Map()
const local = {
  getItem: (k) => store.get(k),
  setItem: (k, v) => store.set(k, v),
}
const trace = new Trace('pickup'),
  step = 1 / 60
for (let i = 0; i <= 3600; i++) {
  const t = i * step
  if (t > 30 && t <= 32) continue
  trace.sample(
    t,
    new Vector3(22 * t, 45, 193),
    new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), t),
    i === 3600,
  )
}
trace.save('liwa', 60, local)
assert.equal(store.size, 1)
assert.ok([...store.values()][0].length < 14000)
assert.equal(readTrace('liwa', 59.99, local), null)
const r = readTrace('liwa', 60, local)
assert.equal(r.body, 'pickup')
const frame = new Object3D()
const at = motion(r.data)
for (const t of [58.1, 0.11, 10.356, 6.75, 60, 59.9, 0]) {
  assert(at(t, frame))
  assert(Math.abs(frame.position.x - 22 * t) < 0.045)
  assert(Math.abs(frame.quaternion.length() - 1) < 0.001)
}
assert(!at(31, frame))
assert(!at(61, frame))
const data = JSON.parse([...store.values()][0])
store.set('shamal.pacer.v1.lahbab', JSON.stringify({ ...data, samples: 'foo' }))
assert.equal(readTrace('lahbab', 60, local), null)
assert.deepEqual(
  timeLoss({ splits: [11, 21, 31], previous: { splits: [12, 18, 34] } }),
  { gap: 4, gate: 2 },
)
assert.equal(
  timeLoss({ splits: [9, 13, 14], previous: { splits: [10, 16, 20] } }),
  null,
)
const m = massif('lahbab')
assert.ok(m.index.array.every((i) => i < m.getAttribute('position').count))
assert.equal(m.getAttribute('aRidge').itemSize, 4)
assert(m.getAttribute('normal').array.every(Number.isFinite))
console.log(
  'Verified four pacers, compact save, recovery gap, rewind, lost time and ridgelines.',
)
