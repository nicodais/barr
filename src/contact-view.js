import { Box3, DynamicDrawUsage } from 'three/webgpu'

// The contact mesh moves with the car and straddles the camera. Partition
// its existing indices into square blocks. A moving view only swaps blocks
// crossing the frustum. Keep one draw, one buffer and the same diagonals.
export function contactView(mesh) {
  const geo = mesh?.geometry
  if (!geo?.index) return
  const pos = geo.attributes.position,
    indices = geo.index
  const side = Math.sqrt(pos.count),
    cells = side - 1
  const across = 8,
    span = cells / across
  if (!Number.isInteger(span) || indices.count !== cells * cells * 6) return
  const size = span * span * 6
  const blocks = []
  const ordered = new indices.array.constructor(indices.count)
  let write = 0,
    version = -1,
    scratch
  for (let x = 0; x < cells; x += span)
    for (let z = 0; z < cells; z += span) {
      blocks.push({ x, z, box: new Box3() })
      for (let row = x; row < x + span; row++) {
        const start = 6 * (row * cells + z)
        ordered.set(indices.array.subarray(start, start + span * 6), write)
        write += span * 6
      }
    }
  indices.array = ordered
  indices.setUsage(DynamicDrawUsage)
  indices.needsUpdate = true

  function bounds({ x, z, box }) {
    const p = pos.array
    let lo = Infinity,
      hi = -Infinity
    for (let i = x; i <= x + span; i++) {
      let k = 3 * (i * side + z) + 1
      for (let j = 0; j <= span; j++, k += 3) {
        lo = Math.min(lo, p[k])
        hi = Math.max(hi, p[k])
      }
    }
    // Vertex shaders blend a ±12 cm rut with +21.2 cm of displaced
    // sand. Pad for both and include the shared vertices on each seam.
    const first = 3 * (x * side + z),
      last = first + 3 * (side + 1) * span
    box.min.set(p[first] - 0.01, lo - 0.25, p[first + 2] - 0.01)
    box.max.set(p[last] + 0.01, hi + 0.25, p[last + 2] + 0.01)
  }

  return (frustum) => {
    if (!frustum || !mesh.visible) {
      geo.setDrawRange(0, Infinity)
      return 0
    }
    if (pos.version !== version) {
      for (const block of blocks) bounds(block)
      version = pos.version
    }
    // r180 may have promoted the original array to Uint32 on upload.
    const a = indices.array
    let first = 0,
      last = blocks.length - 1,
      swapped = 0
    while (first <= last) {
      if (frustum.intersectsBox(blocks[first].box)) {
        first++
        continue
      }
      if (!frustum.intersectsBox(blocks[last].box)) {
        last--
        continue
      }
      if (!scratch || scratch.constructor !== a.constructor)
        scratch = new a.constructor(size)
      const x = first * size,
        y = last * size
      scratch.set(a.subarray(x, x + size))
      a.copyWithin(x, y, y + size)
      a.set(scratch, y)
      const item = blocks[first]
      blocks[first++] = blocks[last]
      blocks[last--] = item
      if (indices.updateRanges.length < 16) {
        indices.addUpdateRange(x, size)
        indices.addUpdateRange(y, size)
      }
      swapped++
    }
    if (swapped) {
      // A hidden pass or a skipped render must not accumulate uploads.
      // At saturation, a single full refresh covers every pending range.
      if (indices.updateRanges.length >= 16) {
        indices.clearUpdateRanges()
        indices.addUpdateRange(0, indices.count)
      }
      indices.needsUpdate = true
    }
    geo.setDrawRange(0, first * size)
    return ((blocks.length - first) * size) / 3
  }
}
