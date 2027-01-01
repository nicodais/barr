// A 128 m tile has 65² shared height samples. Crossing a tile boundary
// can require three new Rapier heightfields in a single simulation frame.
// Prepare the nearest strips progressively on the existing tile records.
// Only completed arrays are exposed to meshes and collision queries.
const span = 128,
  stride = 65,
  samples = stride * stride
export function heights(tile, ground, rows = stride) {
  if (tile.heights) return tile.heights
  const data = (tile.survey ??= new Float32Array(samples))
  const end = Math.min(stride, (tile.progress || 0) + rows)
  const x0 = tile.cx * span,
    z0 = tile.cz * span
  const cached = tile.coarse
  const gap = cached ? 64 / cached.steps : 0
  for (let i = tile.progress || 0; i < end; i++) {
    const x = x0 + 2 * i
    const row = cached && !(i % gap) ? (i / gap) * (cached.steps + 1) : -1
    for (let j = 0; j < stride; j++)
      data[i * stride + j] =
        row >= 0 && !(j % gap) ? cached.y[row + j / gap] : ground(x, z0 + 2 * j)
  }
  tile.progress = end
  if (end === stride) {
    tile.heights = data
    tile.survey = null
    if (tile.tint) tile.coarse = null
    return data
  }
}
export function pigments(tile, colour, rows = stride) {
  if (tile.tint) return tile.tint
  const data = (tile.dye ??= new Float32Array(samples * 3))
  data.fines ??= new Uint8Array(samples * 2)
  const end = Math.min(stride, (tile.filled || 0) + rows)
  const x0 = tile.cx * span,
    z0 = tile.cz * span
  const cached = tile.coarse
  const gap = cached ? 64 / cached.steps : 0
  for (let i = tile.filled || 0; i < end; i++) {
    const x = x0 + 2 * i
    const row = cached && !(i % gap) ? (i / gap) * (cached.steps + 1) : -1
    for (let j = 0; j < stride; j++) {
      if (row >= 0 && !(j % gap))
        copyInk(data, i * stride + j, cached.ink, row + j / gap)
      else colour(data, i * stride + j, x, z0 + 2 * j)
    }
  }
  tile.filled = end
  if (end === stride) {
    tile.tint = data
    tile.dye = null
    if (tile.heights) tile.coarse = null
    return data
  }
}

function copyInk(out, k, src, j) {
  out[3 * k] = src[3 * j]
  out[3 * k + 1] = src[3 * j + 1]
  out[3 * k + 2] = src[3 * j + 2]
  if (out.fines) {
    out.fines[2 * k] = src.fines[2 * j]
    out.fines[2 * k + 1] = src.fines[2 * j + 1]
  }
}

// A neighbour changing detail only changes the stitched edges. Retain
// one raw 16 or 32 grid per resident tile and reuse its coincident samples
// on promotion. Never retain the shared scratch tile used for the horizon.
export function sampleTile(tile, steps, x0, z0, out, ink, ground, paint, both) {
  const n = steps + 1
  if (steps >= 16) ink.fines ??= new Uint8Array(n * n * 2)
  if (steps === stride - 1) {
    const tint = pigments(tile, paint)
    out.set(heights(tile, ground))
    ink.set(tint)
    ink.fines.set(tint.fines)
    return
  }
  const cached = tile.coarse
  if (cached?.steps === steps) {
    out.set(cached.y)
    ink.set(cached.ink)
    ink.fines.set(cached.ink.fines)
    return
  }
  const advance = span / steps
  const skip = (stride - 1) / steps
  const h = tile.heights,
    tint = tile.tint
  for (let i = 0; i < n; i++) {
    const x = x0 + i * advance
    for (let j = 0; j < n; j++) {
      const z = z0 + j * advance,
        k = i * n + j
      if (
        cached &&
        (i * cached.steps) % steps === 0 &&
        (j * cached.steps) % steps === 0
      ) {
        const q = ((i * (cached.steps + 1) + j) * cached.steps) / steps
        out[k] = cached.y[q]
        copyInk(ink, k, cached.ink, q)
        continue
      }
      if (!h && !tint) {
        out[k] = both(ink, k, x, z)
        continue
      }
      const src = (i * stride + j) * skip
      out[k] = h ? h[src] : ground(x, z)
      if (!tint) {
        paint(ink, k, x, z)
        continue
      }
      copyInk(ink, k, tint, src)
    }
  }
  if (
    steps >= 16 &&
    tile.cx !== undefined &&
    (!h || !tint) &&
    (!cached || steps > cached.steps)
  ) {
    const colors = ink.slice(0, 3 * n * n)
    colors.fines = ink.fines.slice(0, 2 * n * n)
    tile.coarse = { steps, y: out.slice(), ink: colors }
  }
}

// If the launch line crosses a tile edge, the first few driving frames
// may be too short to survey the next 3x3 collision neighbourhood. Use
// only existing tiles and idle GPU waits. Heights remain safe to request
// synchronously at any point, even if the driver takes a different line.
export function launchStrip(
  terrain,
  position,
  forward,
  ground,
  clock = performance,
) {
  const { x, z } = position
  const cx = Math.floor(x / span),
    cz = Math.floor(z / span)
  const nextX = Math.floor((x + 18 * forward.x) / span),
    nextZ = Math.floor((z + 18 * forward.z) / span)
  if (cx === nextX && cz === nextZ) return
  const tiles = []
  for (let i = Math.min(cx, nextX) - 1; i <= Math.max(cx, nextX) + 1; i++)
    for (let j = Math.min(cz, nextZ) - 1; j <= Math.max(cz, nextZ) + 1; j++) {
      if (Math.abs(i - cx) <= 1 && Math.abs(j - cz) <= 1) continue
      const tile = terrain.chunks.get(i + ',' + j)
      if (tile && !tile.heights) tiles.push(tile)
    }
  if (!tiles.length) return
  let index = 0
  return (budget = 1.5) => {
    const end = clock.now() + budget
    for (let rows = 0; index < tiles.length && rows < 64; rows += 4) {
      if (heights(tiles[index], ground, 4)) index++
      if (clock.now() >= end) break
    }
    return index < tiles.length
  }
}

// A distant Trail Hunt checkpoint may be outside every resident tile.
// Prepare just the mobile 3x3 collision neighbourhood on the existing
// five-second clock. Never insert speculative tiles into the live world.
// If the countdown ends early, heights() finishes the partially filled grid.
export function towTiles(terrain, point) {
  const x = Math.floor(point.x / span),
    z = Math.floor(point.z / span)
  const chunks = new Map(),
    nearby = []
  for (let cx = x - 1; cx <= x + 1; cx++)
    for (let cz = z - 1; cz <= z + 1; cz++) {
      const key = cx + ',' + cz
      const tile = terrain.chunks.get(key) || {
        cx,
        cz,
        lod: -1,
        edges: '',
        mesh: null,
        collider: null,
      }
      if (!tile.heights) chunks.set(key, tile)
      nearby.push(tile)
    }
  // The first two mesh uploads may happen on the very same frame.
  const distance = (tile) =>
    (tile.cx * span + 64 - point.x) ** 2 + (tile.cz * span + 64 - point.z) ** 2
  nearby.sort((a, b) => distance(a) - distance(b))
  const close = nearby.slice(0, 4).filter((tile) => !tile.tint)
  return chunks.size || close.length ? { chunks, close } : null
}

export function approach(terrain, x, z, ground, colour, clock = performance) {
  // At most nine height grids and four colour grids (under 390 kB).
  // No mesh, collider or GPU allocation until the driver actually returns.
  if (terrain.towTiles) {
    const until = clock.now() + 1.3
    let remaining = 10
    for (const tile of terrain.towTiles.chunks.values()) {
      while (!tile.heights) {
        heights(tile, ground, 1)
        if (!--remaining || clock.now() >= until) return
      }
    }
    for (const tile of terrain.towTiles.close) {
      while (!tile.tint) {
        pigments(tile, colour, 1)
        if (!--remaining || clock.now() >= until) return
      }
    }
    return
  }
  // Do less speculative work on the same frame as a mesh upload.
  const built = terrain.surveyRevision !== terrain.revision
  terrain.surveyRevision = terrain.revision
  const allowance = built || terrain.pending.length ? 0.28 : 0.75
  const deadline = clock.now() + allowance
  const near = terrain.profile.lodDistances[0]
  const dx = x - (terrain.lookX ?? x),
    dz = z - (terrain.lookZ ?? z)
  terrain.lookX = x
  terrain.lookZ = z
  // Rapier needs three tiles together the instant the car crosses a
  // 128 m boundary. Aim down the current path instead of spending the
  // last few frames on a tile behind the car. Discard warps and jitter.
  const travel = Math.sqrt(dx * dx + dz * dz)
  const moving = travel > 0.05 && travel < 6
  const horizon = moving ? Math.min(96, 106 / travel) : 0
  const reach = Math.max(55, horizon * travel)
  let distance = Infinity,
    rate = 0,
    pick
  for (const c of terrain.chunks.values()) {
    if (c.heights && c.tint) continue
    const u = c.cx * span + 64 - x,
      v = c.cz * span + 64 - z
    const toCollider = Math.max(Math.abs(u), Math.abs(v)) - 192
    if (toCollider > reach && toCollider > near + 55 - 192) continue
    const r = Math.sqrt(u * u + v * v)
    const toMesh = r - near
    const margin = c.heights ? toMesh : Math.min(toCollider, toMesh)
    const progress = (c.heights ? c.filled : c.progress) || 0
    const along = u * dx + v * dz
    let rank = margin - along * 0.024 - progress * 0.11
    let due = Infinity
    if (moving && along > 0) {
      // Intersect the path with the square of positions requiring
      // this collider. Reject tiles the driver will just pass beside.
      if (!c.heights && toCollider <= reach) {
        const enter = Math.max(
          0,
          Math.abs(u) <= 192 ? 0 : (u - Math.sign(u) * 192) / dx,
          Math.abs(v) <= 192 ? 0 : (v - Math.sign(v) * 192) / dz,
        )
        if (
          enter <= horizon &&
          Math.abs(u - dx * enter) <= 192.001 &&
          Math.abs(v - dz * enter) <= 192.001
        )
          due = enter
      }
      if (toMesh <= 55) {
        const arrival = Math.max(0, (toMesh * r) / along)
        if (arrival < horizon) due = Math.min(due, arrival)
      }
    }
    if (due < Infinity) {
      // Honor the wall clock after a small guaranteed share. A phone
      // with 1 ms timer granularity can otherwise do just one row per
      // frame until the remaining 190+ rows all become mandatory.
      rate += (stride - progress) / Math.max(1, due - 2)
      rank = due - 512 - progress * 0.015
    } else if (margin > 55) continue
    if (rank < distance) {
      distance = rank
      pick = c
    }
  }
  if (!pick) return
  const minimum = Math.min(8, Math.ceil(rate))
  const useColour = !!pick.heights
  for (let step = 1; step <= 8; step++) {
    const ready = useColour
      ? pigments(pick, colour, 1)
      : heights(pick, ground, 1)
    if (ready || (step >= minimum && clock.now() >= deadline)) break
  }
}

const byDistance = (a, b) =>
  a.priority - b.priority || a.cx - b.cx || a.cz - b.cz

// Each movement used to rebuild the tile list and visit the four seams
// of every tile. The nearest distance threshold bounds how far the car can
// travel without changing any level, seam, visible tile or eviction. A
// chunk boundary always refreshes the physical heightfields immediately.
export function sameTiles(t, x, z, retention) {
  const profile = t.profile
  const cx = Math.floor(x / span),
    cz = Math.floor(z / span)
  const old = t.coverage
  if (
    t.chunks.size &&
    old &&
    old.profile === profile &&
    old.cx === cx &&
    old.cz === cz &&
    (old.x - x) ** 2 + (old.z - z) ** 2 < old.safe
  ) {
    // Pending uploads do not invalidate the coverage test. Keep their
    // nearest-first order at the new position, including deterministic
    // tie breaks from the original west-to-east scan.
    if (t.pending.length) {
      if (!Number.isFinite(t.pending[0].cx)) return false
      t.focusX = x
      t.focusZ = z
      if (t.pending.length > 1) {
        for (const tile of t.pending) {
          const dx = tile.cx * span + 64 - x,
            dz = tile.cz * span + 64 - z
          tile.priority = dx * dx + dz * dz
        }
        t.pending.sort(byDistance)
      }
    }
    return true
  }

  if (!t.chunks.size) {
    t.coverage = null
    return false
  }
  const far = profile.viewDistance
  const rings = profile.lodDistances
  const reach = Math.ceil(far / span)
  let clearance = span
  for (let i = cx - reach; i <= cx + reach; i++) {
    const dx = (i + 0.5) * span - x
    for (let j = cz - reach; j <= cz + reach; j++) {
      const dz = (j + 0.5) * span - z
      const d = Math.sqrt(dx * dx + dz * dz)
      clearance = Math.min(
        clearance,
        Math.abs(d - far),
        Math.abs(d - rings[0]),
        Math.abs(d - rings[1]),
        Math.abs(d - rings[2]),
      )
    }
  }
  // Only previously retained tiles can be evicted here. Tiles created by
  // this refresh are at least the retention distance from that boundary.
  clearance = Math.min(clearance, retention)
  for (const tile of t.chunks.values()) {
    const dx = (tile.cx + 0.5) * span - x,
      dz = (tile.cz + 0.5) * span - z
    const remaining = far + retention - Math.sqrt(dx * dx + dz * dz)
    if (remaining >= 0) clearance = Math.min(clearance, remaining)
  }
  t.coverage = {
    cx,
    cz,
    x,
    z,
    profile,
    safe: Math.max(0, clearance - 1e-6) ** 2,
  }
  return false
}
