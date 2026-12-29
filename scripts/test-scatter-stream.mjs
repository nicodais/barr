import assert from 'node:assert/strict'
import fs from 'node:fs'
import { streamScenery } from '../src/scatter-stream.js'

// Import the original private controller's stream scheduler in isolation.
// Both queues see the same deterministic input, including empty cells.
const base = fs.readFileSync('base/game.js', 'utf8')
const at = base.indexOf('Qh=class{')
const start = base.indexOf('reset(){', at),
  end = base.indexOf('buildCell(A,I){', start)
assert(at >= 0 && end - start < 2500 && end > start)
const Disk = Function(
  'nC',
  'tG',
  'ef',
  'Ef',
  'return class { ' + base.slice(start, end) + ' }',
)(10, 225, 245, 90)
function model(compact = false) {
  const s = new Disk()
  s.cells = new Map()
  s.queue = []
  s.reset()
  s.buildCell = (x, z) => {
    const cell =
      (x * 11 + z * 23) % 19 ? [] : [{ x: x * 10 + 1.7, z: z * 10 + 8.2 }]
    cell.id = x * 65536 + z
    return cell
  }
  s.rebuildInstances = () => {
    s.instances = Array.from(s.cells.values())
      .filter((c) => c.length)
      .map((c) => c.id)
  }
  return compact ? streamScenery(s, 10, 225, 245, 90) : s
}
const before = model(),
  after = model(true)
let path = Array.from({ length: 240 }, (_, i) => [
  Math.sin(i * 0.053) * 358,
  Math.cos(i * 0.092) * 210,
])
path = [...Array(23).fill([5, 2]), ...path, ...Array(22).fill([-1022, 433])]
for (const [i, [x, z]] of path.entries()) {
  for (const s of [before, after]) {
    if (i === 83) s.reset()
    if (i === 176) s.setDensity(0.42)
    s.update(x, z)
  }
  assert.equal(after.queue.length, before.queue.length)
  assert.deepEqual(after.instances, before.instances)
  assert.deepEqual(
    Array.from(after.cells.keys()),
    Array.from(before.cells.values(), (cell) => cell.id),
  )
}
console.log(
  'Ground cover matches every cell and instance through ' +
    path.length +
    ' frames, including resets and teleports.',
)
if (process.argv.includes('--timing')) {
  for (const s of [before, after]) {
    for (let pass = 0; pass < 4; pass++) {
      const start = performance.now()
      for (const [x, z] of path) s.update(x, z)
      console.log(
        s === before ? 'base' : 'stream',
        pass,
        ((performance.now() - start) / path.length).toFixed(3),
        'ms',
      )
    }
  }
}
