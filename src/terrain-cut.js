import { Box3 } from 'three/webgpu'

// Only the contact mesh displaces vertices in its shader. On the surrounding
// tiles the stitched positions bound both triangles of each cell, even at a
// ridge, switch of detail or a negative world coordinate. The four skirts
// live outside that grid and are always kept.
const span = 8
const margin = 0.12
const bounds = new Box3()

// Cache two heights per 8 × 8 block on the recycled render slot. The mesh
// may stay the same while the streamer changes its location or edge heights.
function survey(slot, p, n) {
  const a = p.array,
    side = n + 1
  const heights = (slot.heights ??= new Float32Array(2 * (n / span) ** 2))
  let k = 0
  for (let i = 0; i < n; i += span)
    for (let j = 0; j < n; j += span) {
      let lo = Infinity,
        hi = -Infinity
      for (let x = i; x <= i + span; x++) {
        let start = 3 * (x * side + j) + 1
        for (let end = start + 3 * span; start <= end; start += 3) {
          const h = a[start]
          if (h < lo) lo = h
          if (h > hi) hi = h
        }
      }
      heights[k++] = lo - margin
      heights[k++] = hi + margin
    }
  slot.version = p.version
}

// Use the whole tile sphere for cheap acceptance. A rejected sphere is
// already handled by the renderer, so it need not trigger an index rewrite.
function interior(frustum, sphere) {
  if (!sphere) return false
  for (const plane of frustum.planes)
    if (plane.distanceToPoint(sphere.center) < sphere.radius + margin)
      return false
  return true
}

// Output is a prefix of the same index attribute throughout the lifetime of
// the slot. Preserve triangle order and the original shared index array.
function write(slot, g, n, lo, hi, left, right, start, end, patch) {
  const source = slot.original,
    attr = g.index
  if (attr.array === source) attr.array = source.slice()
  const out = attr.array
  let cursor = 0,
    from = 0,
    dirty = -1
  // A turn commonly changes only the last few rows. Skip the unchanged
  // prefix on both CPU and GPU, even if that prefix contains holes.
  const patchRow =
    slot.patch === patch ? n : Math.min(slot.left, patch ? left : n)
  for (let x = 0; x < n; x++) {
    const shift = x & 31 & ~7
    const mask = ((x < 32 ? lo : hi) >>> shift) & 255
    if (dirty < 0) {
      const old = ((x < 32 ? slot.lo : slot.hi) >>> shift) & 255
      if (mask !== old || x === patchRow) {
        cursor += x * n * 6 - from
        from = x * n * 6
        dirty = cursor
      }
    }
    const cut = x >= left && x < right
    if (!mask && !cut) continue
    for (let z = 0; z < n; z += span) {
      const outside = mask & (1 << (z / span))
      if (!outside && (!cut || z >= end || z + span <= start)) continue
      const a = outside ? z : Math.max(z, start)
      const b = outside ? z + span : Math.min(z + span, end)
      const stop = (x * n + a) * 6
      // Copy contiguous runs between holes without a typed-array view per
      // row. The common full or empty rows have no intermediate allocations.
      if (dirty < 0) cursor += stop - from
      else while (from < stop) out[cursor++] = source[from++]
      from = (x * n + b) * 6
    }
  }
  while (from < source.length) out[cursor++] = source[from++]
  g.setDrawRange(0, cursor)
  // A skipped draw can leave an update pending. Include any earlier
  // start, and upload through the last index that can actually be drawn.
  if (attr.updateRanges.length)
    dirty = Math.min(dirty, attr.updateRanges[0].start)
  attr.clearUpdateRanges()
  attr.addUpdateRange(dirty, cursor - dirty)
  attr.needsUpdate = true
  slot.lo = lo
  slot.hi = hi
  slot.left = patch ? left : n
  slot.patch = patch
  slot.hidden = (source.length - cursor) / 3
}

function tileCut(slot, g, n, view, box, radius) {
  const p = g.attributes.position,
    a = p.array,
    side = n + 1
  let lo = 0,
    hi = 0
  if (
    view &&
    n >= 32 &&
    n <= 64 &&
    n % span === 0 &&
    !interior(view, g.boundingSphere)
  ) {
    if (slot.version !== p.version) survey(slot, p, n)
    let k = 0
    for (let i = 0; i < n; i += span) {
      const x0 = a[3 * i * side] - margin,
        x1 = a[3 * (i + span) * side] + margin
      let mask = 0
      for (let j = 0; j < n; j += span) {
        bounds.min.set(x0, slot.heights[k++], a[3 * j + 2] - margin)
        bounds.max.set(x1, slot.heights[k++], a[3 * (j + span) + 2] + margin)
        if (!view.intersectsBox(bounds)) mask |= 1 << (j / span)
      }
      if (i < 32) lo |= mask << i
      else hi |= mask << (i - 32)
    }
  }
  let left = 0,
    right = 0,
    start = 0,
    end = 0,
    patch = 0
  // Coarse sand is already discarded inside the moving contact patch.
  // Leave the 35 cm seam and any partially intersected cells intact.
  if (radius > 0) {
    const dx = (a[3 * n * side] - a[0]) / n,
      dz = (a[3 * n + 2] - a[2]) / n
    left = Math.max(0, Math.ceil((box.x - radius - a[0]) / dx))
    right = Math.min(n, Math.floor((box.x + radius - a[0]) / dx))
    start = Math.max(0, Math.ceil((box.y - radius - a[2]) / dz))
    end = Math.min(n, Math.floor((box.y + radius - a[2]) / dz))
    if (left < right && start < end)
      patch = ((left * 128 + right) * 128 + start) * 128 + end
    else left = right = 0
  }
  if (slot.lo !== lo || slot.hi !== hi || slot.patch !== patch) {
    write(slot, g, n, lo, hi, left, right, start, end, patch)
  }
  return slot.hidden
}

export function terrainCut(terrain) {
  const slots = new WeakMap()
  return (view) => {
    const box = terrain?.sand?.uPatchArea?.value
    if (!box || !terrain.chunks) return 0
    const radius =
      box.w > 0.5 && terrain.surface?.mesh?.visible ? box.z - 0.35 : 0
    let hidden = 0
    for (const c of terrain.chunks.values()) {
      const g = c.mesh?.geometry,
        n = g?.userData.resolution
      if (!n || !g.index || !g.attributes.position) continue
      if (view && g.boundingSphere && !view.intersectsSphere(g.boundingSphere))
        continue
      let slot = slots.get(g)
      if (!slot) {
        slot = {
          original: g.index.array,
          lo: 0,
          hi: 0,
          patch: 0,
          left: n,
          hidden: 0,
        }
        slots.set(g, slot)
      }
      hidden += tileCut(slot, g, n, view, box, radius)
    }
    return hidden
  }
}
