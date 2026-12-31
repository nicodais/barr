import { patchGrid } from './treads.js'

// Centre the first driving patch on the nearest landscape vertex.
// Keep eight-metre moves for overlapping rows and a small dead band
// to prevent flips when the suspension rocks across a boundary.
export function patchCenter(value, previous) {
  const delta = value - previous
  if (Math.abs(delta) <= 4.25) return previous
  if (Math.abs(delta) < 12) return previous + Math.sign(delta) * 8
  return Math.round(value / 2) * 2
}

// Retain the full 12.5 cm resolution in the central twelve metres.
// On mobile, coarsen the fringe progressively. All 25 original sample
// lines and both diagonals stay aligned with the landscape. The physical
// field remains 193² on both paths.
export const compactGrid = Float32Array.from({ length: 145 }, (_, i) => {
  const t = i - 72,
    d = Math.abs(t)
  const m =
    d <= 48
      ? d / 8
      : d <= 56
        ? 6 + (d - 48) / 4
        : d <= 64
          ? 8 + (d - 56) / 2
          : d <= 68
            ? 12 + (d - 64)
            : 16 + (d - 68) * 2
  return 12 + Math.sign(t) * m * 0.5
})
const lookup = new Map()
function weights(grid) {
  const size = grid.length
  let table = lookup.get(size)
  if (table) return table
  // A patch moves in 8 m steps. Its coordinates change but the local
  // triangle indices and barycentric weights are invariant. Grid entries are
  // multiples of 1/16, so a packed table is exact (reused).
  table = new Uint32Array(size * size)
  for (let x = 0, k = 0; x < size; x++) {
    const i = Math.min(23, Math.floor(grid[x]))
    const u = (grid[x] - i) * 16
    for (let z = 0; z < size; z++) {
      const j = Math.min(23, Math.floor(grid[z]))
      const v = (grid[z] - j) * 16
      const base = i * 25 + j
      table[k++] =
        base |
        ((u > v ? 25 : 1) << 10) |
        ((16 - Math.max(u, v)) << 15) |
        (Math.abs(u - v) << 20)
    }
  }

  lookup.set(size, table)
  return table
}

// Terrain height and albedo are fixed within a map. Moving the patch by
// eight metres reuses 21 out of 25 rows. Copy towards the vacated side,
// including reverse travel. Clearing the surface invalidates both origins.
export function samplePatch(bed, cx, cz, height, colour) {
  const h = (bed.patchY ??= new Float32Array(625))
  const rgb = (bed.patchRGB ??= new Float32Array(1875))
  const normal = (bed.patchN ??= new Float32Array(1875))
  const dx = (cx - bed.cx) * 0.5,
    dz = (cz - bed.cz) * 0.5
  const overlap =
    Number.isInteger(dx) &&
    Number.isInteger(dz) &&
    Math.abs(dx) < 25 &&
    Math.abs(dz) < 25
  // The patch and the physics heights share the same 2 m lattice.
  // Read the unstitched samples, never a deformed rendered vertex.
  let column, rowZ, tile
  const tiles = !(cx % 2 || cz % 2) && bed.tiles
  const z0 = overlap ? Math.max(0, -dz) : 25,
    z1 = overlap ? Math.min(25, 25 - dz) : 25
  for (let n = 0; n < 25; n++) {
    const i = dx < 0 ? 24 - n : n
    const row = i * 25
    const kept = overlap && i + dx >= 0 && i + dx < 25
    if (kept) {
      const delta = dx * 25 + dz
      const from = row + z0 + delta,
        to = row + z1 + delta
      h.copyWithin(row + z0, from, to)
      rgb.copyWithin((row + z0) * 3, from * 3, to * 3)
      normal.copyWithin((row + z0) * 3, from * 3, to * 3)
    }
    const x = cx - 24 + i * 2
    for (let j = 0; j < 25; j++) {
      if (kept && j >= z0 && j < z1) continue
      const k = row + j,
        z = cz - 24 + j * 2
      if (tiles) {
        const u = Math.floor(x / 128),
          v = Math.floor(z / 128)
        if (u !== column || v !== rowZ) {
          column = u
          rowZ = v
          tile = tiles.get(u + ',' + v)
        }
        const at = (x - u * 128) * 32.5 + (z - v * 128) * 0.5
        h[k] = tile?.heights ? tile.heights[at] : height(x, z)
        if (tile?.tint) {
          for (let c = 0; c < 3; c++) rgb[3 * k + c] = tile.tint[3 * at + c]
          continue
        }
      } else h[k] = height(x, z)
      colour(rgb, k, x, z)
    }
  }
  for (let i = 0; i < 25; i++) {
    const kept = overlap && i + dx >= 0 && i + dx < 25
    for (let j = 0; j < 25; j++) {
      // Recompute where the 2 m border meets fresh terrain to preserve
      // the exact float conversion used on either side of the seam.
      if (
        kept &&
        j > z0 &&
        j < z1 - 1 &&
        i > 0 &&
        i < 24 &&
        i + dx > 0 &&
        i + dx < 24
      )
        continue
      const k = 25 * i + j,
        x = cx - 24 + i * 2,
        z = cz - 24 + j * 2
      const nx =
        ((i > 0 ? h[k - 25] : height(x - 2, z)) -
          (i < 24 ? h[k + 25] : height(x + 2, z))) *
        0.25
      const nz =
        ((j > 0 ? h[k - 1] : height(x, z - 2)) -
          (j < 24 ? h[k + 1] : height(x, z + 2))) *
        0.25
      const r = 1 / Math.sqrt(nx * nx + 1 + nz * nz)
      normal[3 * k] = nx * r
      normal[3 * k + 1] = r
      normal[3 * k + 2] = nz * r
    }
  }
  bed.cx = cx
  bed.cz = cz
}

export function fitPatch(
  cx,
  cz,
  heights,
  colors,
  normals,
  positions,
  paint,
  shading,
) {
  const grid =
    positions.length === compactGrid.length ** 2 * 3 ? compactGrid : patchGrid
  const size = grid.length,
    table = weights(grid)
  let i = 0,
    k = 0
  const left = cx - 24,
    top = cz - 24
  for (let a = 0; a < size; a++) {
    const x = left + 2 * grid[a]
    for (let b = 0; b < size; b++) {
      const code = table[i++]
      let lo = code & 1023,
        mid = lo + ((code >> 10) & 31),
        hi = lo + 26
      const u = ((code >> 15) & 31) / 16,
        v = (code >> 20) / 16,
        w = 1 - u - v
      positions[k] = x
      positions[k + 1] = heights[lo] * u + heights[mid] * v + heights[hi] * w
      positions[k + 2] = top + 2 * grid[b]
      lo *= 3
      mid *= 3
      hi *= 3
      for (let d = 0; d < 3; d++, k++) {
        paint[k] = colors[lo + d] * u + colors[mid + d] * v + colors[hi + d] * w
        shading[k] =
          normals[lo + d] * u + normals[mid + d] * v + normals[hi + d] * w
      }
    }
  }
}
