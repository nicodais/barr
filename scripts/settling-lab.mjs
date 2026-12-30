// CPU and exact-output check for partial uploads. Optionally pass an
// earlier tree as a second argument to compare the very same wheel paths.
// Append --slope to exercise the transfer from the berm to the next cell.
// Add --pairs to warm both trees and time six comparisons in alternating order.
import { wheelPath } from './settling-path.mjs'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'

const args = process.argv
  .slice(2)
  .filter((a) => a !== '--slope' && a !== '--pairs')
const frames = Number(args[0] || 900)
if (process.argv.includes('--pairs')) {
  assert.ok(args[1], 'Pass a frame count and an earlier tree for --pairs')
  const roots = [args[1], '.']
  const runs = [[], []]
  for (const root of roots) await drive(root, 300)
  for (let round = 0; round < 6; round++) {
    for (const i of round % 2 ? [1, 0] : [0, 1]) {
      const result = await drive(roots[i], frames)
      runs[i].push(result)
      console.log(
        round,
        result.root,
        result.cpu,
        result.settled,
        result.uploaded,
        result.writes,
      )
    }
    compare(runs[0][round], runs[1][round])
  }
  for (const [i, samples] of runs.entries()) {
    const median = (field) => {
      const sorted = samples.map((s) => s[field]).sort((a, b) => a - b)
      return (sorted[2] + sorted[3]) / 2
    }
    console.log('Median (ms)', roots[i], {
      cpu: median('cpu'),
      settled: median('settled'),
      uploaded: median('uploaded'),
    })
  }
} else {
  const current = await drive('.', frames)
  console.log(current)
  if (args[1]) {
    const previous = await drive(args[1], frames)
    console.log(previous)
    compare(current, previous)
  }
}
function compare(a, b) {
  assert.equal(a.output, b.output)
  assert.equal(a.contacts, b.contacts)
}
async function drive(root, frames) {
  const module = async (file) =>
    import(pathToFileURL(resolve(root, 'src', file + '.js')))
  const { localTracks, contactTexel } = await module('stream')
  const { bedPhysics } = await module('transport')
  const replay = wheelPath(
    { localTracks, contactTexel },
    bedPhysics,
    process.argv.includes('--slope'),
  )
  const sum = createHash('sha256')
  const start = process.cpuUsage()
  const { bed, writes, settled, uploaded } = replay(frames, (pixels) =>
    sum.update(pixels),
  )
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
