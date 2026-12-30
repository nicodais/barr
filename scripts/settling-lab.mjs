// CPU and exact-output check for partial uploads. Optionally pass an
// earlier tree as a second argument to compare the very same wheel paths.
// Append --slope to exercise the transfer from the berm to the next cell.
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'

const args = process.argv.slice(2).filter((a) => a !== '--slope')
const frames = Number(args[0] || 900)
const current = await drive('.', frames)
console.log(current)
if (args[1]) {
  const previous = await drive(args[1], frames)
  console.log(previous)
  assert.equal(current.output, previous.output)
  assert.equal(current.contacts, previous.contacts)
}
async function drive(root, frames) {
  const module = async (file) =>
    import(pathToFileURL(resolve(root, 'src', file + '.js')))
  const { localTracks, contactTexel } = await module('stream')
  const { bedPhysics } = await module('transport')
  const size = 193,
    offset = 96,
    n = 4 * size * size
  const pixels = new Uint8Array(n)
  const sum = createHash('sha256')
  let writes = 0,
    settled = 0,
    uploaded = 0
  const bed = {
    uniforms: { uContactSize: { value: size } },
    time: 0,
    cx: 0,
    cz: 0,
    pixels,
    stats: {},
    texture: {},
    changed: new Set(),
    clear() {
      this.changed.clear()
      this.marks.clear()
    },
    writePixel(k, c) {
      writes++
      contactTexel(pixels, size, k, c?.depth || 0, c?.packed || 0)
    },
  }
  if (process.argv.includes('--slope'))
    bed.patchY = Float32Array.from(
      { length: 25 * 25 },
      (_, i) => 0.82 * (i % 25) + 0.9 * Math.sin(i / 25),
    )
  localTracks(bed)
  const step = bedPhysics(bed)
  bed.upload()
  let x = 0,
    z = 0
  const travel = 0.85,
    path = {
      travel,
      depth: 0.076,
      soft: 0.81,
      half: 0.146,
      slide: 0.82,
      slip: 0.62,
      bank: 0.74,
      slope: 0.12,
    }
  const start = process.cpuUsage()
  for (let i = 0; i < frames; i++) {
    const turn = 0.78 * Math.sin(i * 0.028)
    const ux = Math.sin(turn),
      uz = Math.cos(turn)
    x += ux * travel
    z += uz * travel
    if (i % 600 === 599) {
      x = 0
      z = 0
    }
    const a = performance.now()
    for (let k = 0; k < 2; k++) {
      bed.time += 1 / 60
      step(1 / 60)
    }
    settled += performance.now() - a
    for (const side of [-1, 1])
      for (const axle of [-1, 1]) {
        path.x = x + side * 0.785 + axle * 0.39
        path.z = z + axle * 1.4
        path.ux = ux
        path.uz = uz
        path.slide = turn
        path.bank = 0.24 + Math.abs(turn) * 0.75
        path.depth = 0.051 + 0.039 * side * turn + 0.01 * axle
        bed.stamp(path)
      }
    if (i % 2 === 1) bed.deposit(x + 1.2, z - 1.2, 0.28, 0.91, 0.02)
    const b = performance.now(),
      cx = Math.round(x / 8) * 8,
      cz = Math.round(z / 8) * 8
    if (cx !== bed.cx || cz !== bed.cz || i % 16 === 15) {
      bed.cx = cx
      bed.cz = cz
      bed.upload()
    } else if (bed.changed.flush) bed.changed.flush(bed)
    else {
      const ix = bed.cx * 4 - offset,
        iz = bed.cz * 4 - offset
      for (const dest of bed.changed) {
        const k =
          (ix + (dest % size) + 32768) * 65536 +
          iz +
          Math.floor(dest / size) +
          32768
        bed.writePixel(dest, bed.marks.get(k))
      }
    }
    bed.changed.clear()
    uploaded += performance.now() - b
    sum.update(pixels)
    assert.ok(bed.marks.size <= 24000)
  }
  const { user, system } = process.cpuUsage(start)
  // Sub-texel changes can affect grip on a second pass. Compare the
  // unquantised contact history in eviction order outside the timing loop.
  const cells = createHash('sha256')
  const state = new Float64Array(6)
  for (const [key, cell] of bed.marks) {
    state[0] = key
    state[1] = cell.depth
    state[2] = cell.packed
    state[3] = cell.dx
    state[4] = cell.dz
    state[5] = cell.time
    cells.update(state)
  }
  return {
    root,
    frames,
    writes,
    cpu: Math.round((user + system) * 0.001),
    settled: Math.round(settled),
    uploaded: Math.round(uploaded),
    output: sum.digest('hex'),
    contacts: cells.digest('hex'),
  }
}
