// Ground cover crosses a ten-metre cell boundary several times per second.
// Keep one ordered disc and reuse a numeric queue. The old pass formatted,
// split and parsed about 3,500 coordinate strings on every crossing.
const key = (x, z) => x * 65536 + z
export function streamScenery(s, width, radius, cull, budget) {
  const n = Math.ceil(radius / width),
    offsets = []
  for (let i = -n; i <= n; i++)
    for (let j = -n; j <= n; j++) {
      const r = i * i + j * j
      if (r <= n * n) offsets.push({ i, j, r })
    }
  // Use the same stable order as the original terrain generator, including
  // ties, so a partly loaded kilometre looks the same across both backends.
  offsets.sort((a, b) => b.r - a.r)
  const queue = s.queue
  let x = 0,
    z = 0
  const evict = (cell, k) => {
    const dx = cell.x - x,
      dz = cell.z - z
    if (dx * dx + dz * dz > cull * cull) {
      s.cells.delete(k)
      if (cell.length) s.dirty = true
    }
  }
  s.visitNearby = (px, pz, visit) => {
    const a = Math.floor(px / width),
      b = Math.floor(pz / width)
    for (let i = a - 1; i <= a + 1; i++)
      for (let j = b - 1; j <= b + 1; j++) {
        const chunk = s.cells.get(key(i, j))
        if (chunk)
          for (let k = 0; k < chunk.length; k++)
            if (chunk[k].seated) visit(chunk[k])
      }
  }
  s.update = (px, pz) => {
    const a = Math.floor(px / width),
      b = Math.floor(pz / width)
    if (a !== s.lastCx || b !== s.lastCz) {
      if (!s.cells.size) s.dirty = true
      s.lastCx = a
      s.lastCz = b
      queue.length = 0
      const base = key(a, b)
      for (let i = 0; i < offsets.length; i++) {
        const d = offsets[i]
        if (!s.cells.has(base + key(d.i, d.j))) queue.push(i)
      }
      x = px
      z = pz
      s.cells.forEach(evict)
    }
    let left = budget
    while (left-- && queue.length) {
      const d = offsets[queue.pop()],
        i = a + d.i,
        j = b + d.j
      const cell = s.buildCell(i, j)
      cell.x = cell[0]?.x ?? (i + 0.5) * width
      cell.z = cell[0]?.z ?? (j + 0.5) * width
      s.cells.set(key(i, j), cell)
      // A new cell always goes at the end in Map order. Existing poses
      // keep their slot until an eviction, reset or density change.
      if (cell.length && !s.dirty) {
        if (s.appendCell) s.appendCell(cell)
        else s.dirty = true
      }
    }
    if (s.dirty) {
      s.rebuildInstances()
      s.dirty = false
    }
  }
  return s
}
