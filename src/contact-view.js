import { Box3, StreamDrawUsage } from 'three/webgpu'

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
  // Split the dense grids more finely to keep fewer off-screen vertices
  // in a chase view. The positions, UVs, diagonals and normals are untouched.
  const across = cells >= 128 && cells % 16 === 0 ? 16 : 8,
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
  indices.setUsage(StreamDrawUsage)
  indices.needsUpdate = true

  // Swaps preserve the complete index array on the CPU. Send only the
  // visible prefix to the GPU. Keep the dirty tail for a widening view,
  // a skipped draw, or a shadow pass that needs the entire patch.
  const dirty = new Uint8Array(blocks.length)
  let submitted = 0
  function upload(count, swapped) {
    if (!swapped) {
      let i = submitted
      while (i < count && !dirty[i]) i++
      if (i >= count) return
    }
    submitted = count
    // Combine adjacent changes first. Merge across the shortest gaps on
    // fast turns to bound API calls even when the camera swings around.
    let gap = 0
    do {
      indices.clearUpdateRanges()
      let start = -1,
        end = 0,
        next = Infinity
      for (let i = 0; i < count; i++) {
        if (!dirty[i]) continue
        if (start < 0) start = i
        else if (i - end > gap) {
          indices.addUpdateRange(start * size, (end - start) * size)
          next = Math.min(next, i - end)
          start = i
        }
        end = i + 1
      }
      indices.addUpdateRange(start * size, (end - start) * size)
      gap = next
    } while (indices.updateRanges.length > 6)
    indices.needsUpdate = true
  }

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
    // Three clears the pending ranges when it consumes an upload.
    if (submitted && !indices.updateRanges.length) {
      dirty.fill(0, 0, submitted)
      submitted = 0
    }
    if (!frustum || !mesh.visible) {
      upload(blocks.length, false)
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
      dirty[first] = dirty[last] = 1
      const item = blocks[first]
      blocks[first++] = blocks[last]
      blocks[last--] = item
      swapped++
    }
    upload(first, swapped)
    geo.setDrawRange(0, first * size)
    return ((blocks.length - first) * size) / 3
  }
}
