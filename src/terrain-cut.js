// The contact patch and the dunes overlap. Each backend discards background
// fragments inside the patch in its *pixel* shader. Reject whole covered
// cells here so a phone never has to shade that hidden layer of sand. Keep
// the 35 cm blend, every partially covered cell and all four seam skirts.
export function trimCells(geometry, original, patch) {
  const n = geometry.userData.resolution
  const p = geometry.attributes.position.array
  const dx = (p[3 * n * (n + 1)] - p[0]) / n
  const dz = (p[2 + 3 * n] - p[2]) / n
  const half = patch.z - 0.35
  if (!(n > 0 && dx > 0 && dz > 0 && half > 0 && patch.w > 0.5)) return 0
  const left = Math.max(0, Math.ceil((patch.x - half - p[0]) / dx))
  const right = Math.min(n, Math.floor((patch.x + half - p[0]) / dx))
  const start = Math.max(0, Math.ceil((patch.y - half - p[2]) / dz))
  const end = Math.min(n, Math.floor((patch.y + half - p[2]) / dz))
  if (!(left < right && start < end)) return 0

  // The pinned generator shares one canonical index array between slots.
  // Isolate just the overlapping ones. Preserve attribute identity, GPU
  // capacity and the canonical array for subsequent tile reuse.
  const attr = geometry.index
  if (attr.array === original) attr.array = original.slice()
  let from = 0,
    written = 0
  for (let row = left; row < right; row++) {
    const stop = (row * n + start) * 6
    attr.array.set(original.subarray(from, stop), written)
    written += stop - from
    from = (row * n + end) * 6
  }
  attr.array.set(original.subarray(from), written)
  written += original.length - from
  geometry.setDrawRange(0, written)
  attr.needsUpdate = true
  return (original.length - written) / 3
}

export function terrainCut(terrain) {
  const canonical = new WeakMap()
  const masked = new Set()
  let x,
    z,
    half,
    rev,
    hidden = 0
  return () => {
    const box = terrain?.sand?.uPatchArea?.value
    if (!box || !terrain.chunks) return 0
    const radius = box.w > 0.5 && terrain.surface?.mesh?.visible ? box.z : 0
    const moved = x !== box.x || z !== box.y || half !== radius
    if (!moved && rev === terrain.revision) return hidden
    x = box.x
    z = box.y
    half = radius
    rev = terrain.revision
    hidden = 0
    // A revision can replace a tile far from the car. Never dirty the
    // existing buffers simply because the far horizon streamed a tile.
    for (const geo of masked) {
      const info = canonical.get(geo)
      if (!moved && info.version === geo.attributes.position.version) {
        hidden += info.removed
        continue
      }
      geo.index.array.set(info.original)
      geo.index.needsUpdate = true
      geo.setDrawRange(0, Infinity)
      masked.delete(geo)
    }
    if (!radius) return 0
    for (const c of terrain.chunks.values()) {
      const geo = c.mesh?.geometry
      if (!geo || masked.has(geo) || !geo.index || !geo.userData.resolution)
        continue
      const n = geo.userData.resolution,
        p = geo.attributes.position
      const offset = 3 * ((n + 1) * (n + 1) - 1)
      if (
        p.array[0] >= x + half ||
        p.array[2] >= z + half ||
        p.array[offset] <= x - half ||
        p.array[offset + 2] <= z - half
      )
        continue
      const info = canonical.get(geo) || { original: geo.index.array }
      info.removed = trimCells(geo, info.original, box)
      if (!info.removed) continue
      info.version = p.version
      canonical.set(geo, info)
      masked.add(geo)
      hidden += info.removed
    }
    return hidden
  }
}
