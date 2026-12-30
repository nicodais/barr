import assert from 'node:assert/strict'
import { InstancedBufferAttribute } from 'three/webgpu'
import { queueGrains } from '../src/grain-ranges.js'

const a = new InstancedBufferAttribute(new Float32Array(97 * 4), 4)
const uploaded = new Float32Array(a.array.length)
let cursor = 0
function emit(n, limit = a.count) {
  const first = cursor
  const version = a.version
  for (let i = 0; i < n; i++) {
    a.setXYZW(cursor, version + 1, i, 5, -1)
    cursor = (cursor + 1) % limit
  }
  queueGrains(a, first, cursor, limit)
  assert.equal(a.version, version + 1)
  assert.ok(a.updateRanges.length > 0 && a.updateRanges.length <= 2)
}
function draw() {
  for (const { start, count } of a.updateRanges) {
    assert.ok(start >= 0 && count > 0 && start + count <= a.array.length)
    uploaded.set(a.array.subarray(start, start + count), start)
  }
  a.clearUpdateRanges()
  assert.deepEqual(uploaded, a.array)
}
emit(82)
draw()
emit(8)
emit(7)
emit(4)
assert.deepEqual(a.updateRanges, [
  { start: 82 * 4, count: 15 * 4 },
  { start: 0, count: 4 * 4 },
])
emit(78)
assert.deepEqual(a.updateRanges, [{ start: 0, count: a.array.length }])
draw()
// Exercise sparse draws, many laps without a draw, and changing the
// active ring size before pending edits have reached the graphics API.
let limit = a.count
for (let i = 1; i <= 5000; i++) {
  if (i % 71 === 0) {
    cursor = 0
    limit = limit === a.count ? 43 : a.count
  }
  emit(1 + ((i * 43) % 13), limit)
  if (i % 31 < 12 || i % 101 === 0) draw()
}
draw()
console.log(
  'Grain ring uploads match every pending emission across skipped draws.',
)
