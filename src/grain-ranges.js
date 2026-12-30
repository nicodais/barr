// The particle ring advances with the simulation, even when the renderer
// skips a frame. Three clears updateRanges only after consuming the edits.
// Keep the union of all pending writes, in attribute component units.
function span(attr, start, end) {
  if (end <= start) return
  const ranges = attr.updateRanges
  let merged
  for (let i = 0; i < ranges.length; i++) {
    const range = ranges[i]
    const stop = range.start + range.count
    if (end < range.start || start > stop) continue
    start = Math.min(start, range.start)
    end = Math.max(end, stop)
    // A write bridging both spans folds the second into the first.
    if (merged) ranges.pop()
    else merged = range
  }
  if (merged) {
    merged.start = start
    merged.count = end - start
    return
  }
  // A continuous ring needs at most two spans across the wrap. A reset
  // or quality switch can leave a disjoint previous range pending.
  if (ranges.length === 2) {
    attr.clearUpdateRanges()
    attr.addUpdateRange(0, attr.array.length)
  } else attr.addUpdateRange(start, end - start)
}

export function queueGrains(attr, first, next, limit) {
  const stride = attr.itemSize
  if (next < first) {
    span(attr, first * stride, limit * stride)
    first = 0
  }
  span(attr, first * stride, next * stride)
  attr.needsUpdate = true
}
