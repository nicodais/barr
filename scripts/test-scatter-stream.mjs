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

// Exercise the generated scatter body against the original one. Count the
// actual probes too, since skipping a steep hillside or rejected gravel
// should not change the output for any seed or density.
{
  const seed = (a, b) => (Math.imul(a, 73856093) ^ Math.imul(b, 19349663)) >>> 0
  const roll = (a, b) => seed(a, b) / 4294967296
  function source(text) {
    const i = text.indexOf('buildCell(A,I){'),
      j = text.indexOf('rebuildInstances(){', i)
    assert(i > 0 && j > i && j - i < 1200)
    let surfaceCalls = 0,
      heightCalls = 0,
      fieldCalls = 0
    const field = (x, z) => {
      fieldCalls++
      return { x, z, n: Math.sin(x * 0.11 + z * 0.31) }
    }
    const surface = (x, z, f = field(x, z)) => {
      assert(f.x === x && f.z === z)
      surfaceCalls++
      return { softness: Math.abs(f.n), greatDune: Math.cos(x * 0.03) ** 2 }
    }
    const height = (x, z, f = field(x, z)) => {
      assert(f.x === x && f.z === z)
      heightCalls++
      return 1.32 * f.n + Math.cos(x * 0.06 - z * 0.17)
    }
    const env = {
      window: { Desert: {} },
      qB: null,
      nC: 10,
      of: 0.42,
      sf: 0.62,
      DD: (x, z) => roll(x, z),
      _I: roll,
      GQ: (x, z) => surface(x, z).softness,
      DE: surface,
      KA: height,
      pQ: (x, z) => roll(Math.round(x), Math.round(z)),
      BG: (a, b, x) => a + (b - a) * x,
      lD: field,
      surfaceWithField: surface,
      heightWithField: height,
    }
    const C = Function(
      ...Object.keys(env),
      'return class {' + text.slice(i, j) + '}',
    )(...Object.values(env))
    return {
      disk: new C(),
      counts: () => [fieldCalls, surfaceCalls, heightCalls],
    }
  }
  const original = source(base),
    revised = source(fs.readFileSync('dist/game.js', 'utf8'))
  for (const scale of [0.48, 1]) {
    revised.disk.densityScale = original.disk.densityScale = scale
    for (let i = -40; i <= 40; i++)
      for (let j = -40; j <= 40; j++)
        assert.deepEqual(
          revised.disk.buildCell(i, j),
          original.disk.buildCell(i, j),
        )
  }
  const before = original.counts(),
    after = revised.counts()
  assert(after.every((v, i) => v < before[i]))
  console.log(
    'Matched 13,122 scatter cells. Dune, surface and height samples',
    before,
    'to',
    after,
  )
}

// Simulate both a growing queue and a full disc on a low-capacity phone.
// Every streamed slot (including overflows) must match the full rebuild.
{
  const T = await import('three/webgpu')
  const { seatScatter } = await import('../src/footing.js')
  const s = model(true)
  const m = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshBasicMaterial(),
    49,
  )
  s.meshes = { gravel: m }
  s.dummy = new T.Object3D()
  const build = s.buildCell
  s.buildCell = (x, z) => {
    const row = build(x, z)
    if (row.length)
      Object.assign(row[0], { species: 'gravel', rotation: 0.36, scale: 0.4 })
    return row
  }
  const chunks = new Map(),
    terrain = { chunks, revision: 0 }
  seatScatter({ terrain, scatter: s, groundAt: (x, z) => x * 0.3 + z * 0.17 })
  let appended = 0,
    rebuilds = 0
  const append = s.appendCell,
    rebuild = s.rebuildInstances
  s.appendCell = (row) => {
    appended++
    append(row)
  }
  s.rebuildInstances = () => {
    rebuilds++
    rebuild()
  }
  for (let i = 0; i < path.length; i++) {
    if (i === 83) s.reset()
    if (i === 176) s.setDensity(0.42)
    if (i % 9 === 0) {
      const key = '0,0'
      const c = chunks.get(key) || {}
      c.revision = ++terrain.revision
      if (i % 18 === 0) c.coreRevision = c.revision
      chunks.set(key, c)
    }
    s.update(...path[i])
    const cells = Array.from(s.cells.values()).flat()
    assert.equal(m.count, Math.min(cells.length, 49))
    for (const [j, o] of cells.entries()) {
      assert.equal(o.seated, j < 49)
      if (o.seated) assert.equal(o.slot, j)
    }
    const before = m.instanceMatrix.array.slice(0, 16 * m.count)
    rebuild()
    assert.deepEqual(m.instanceMatrix.array.slice(0, 16 * m.count), before)
  }
  assert(appended > 20 && rebuilds > 0)
  m.geometry.dispose()
  m.material.dispose()
  m.dispose()
  console.log(
    'Incremental scatter matched full reseating with',
    appended,
    'appended cells and',
    rebuilds,
    'rebuilds',
  )
}
