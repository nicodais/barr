// A neighbour can change detail while our own resolution stays fixed.
// Only its matching edge and the adjacent normals then need to move.
// Keep the interior, colour, index, collider and mesh identity intact.
export function stitch(terrain, chunk, steps, edges, height, skirt) {
  const geometry = chunk.mesh?.geometry
  if (!geometry || steps !== geometry.userData.resolution) return false
  const grid = chunk.heights ? 64 : chunk.coarse?.steps
  if (!grid || grid < steps || grid % steps) return false
  const source = chunk.heights || chunk.coarse.y
  const stride = steps + 1,
    step = 128 / steps,
    skip = grid / steps
  const { position, normal } = geometry.attributes
  const p = position.array,
    n = normal.array
  const x0 = chunk.cx * 128,
    z0 = chunk.cz * 128
  const top = stride * stride
  const old = chunk.edges
  // Match the side order in the terrain builder. At the supported
  // resolutions each edge ratio is one digit (1, 2, 4 or 8).
  if (old?.length !== 7) return false
  let changed = 0
  function side(face, ratio, base, along, row, inc) {
    if (old.charCodeAt(2 * face) - 48 === ratio) return
    changed |= 1 << face
    const border = top + 2 * face * stride
    for (let i = 1; i < steps; i++) {
      const off = i % ratio
      const a = base + (i - off) * along
      const y = off
        ? source[a] * (1 - off / ratio) +
          source[a + ratio * along] * (off / ratio)
        : source[a]
      p[3 * (row + i * inc) + 1] = y
      // The generator writes the edge into Float32 before the skirt.
      const floor = p[3 * (row + i * inc) + 1]
      p[3 * (border + i) + 1] = floor - 0.06
      p[3 * (border + stride + i) + 1] = floor - skirt
    }
  }
  side(0, edges.west, 0, skip, 0, 1)
  side(1, edges.east, grid * (grid + 1), skip, steps * stride, 1)
  side(2, edges.south, 0, skip * (grid + 1), 0, stride)
  side(3, edges.north, grid, skip * (grid + 1), steps, stride)
  if (!changed) return true
  // Finish all four edges first. Corner normals depend on two sides.
  function shade(i, j) {
    const k = 3 * (i * stride + j)
    const x = x0 + i * step,
      z = z0 + j * step
    const west = i ? p[k - 3 * stride + 1] : height(x - step, z)
    const east = i < steps ? p[k + 3 * stride + 1] : height(x + step, z)
    const south = j ? p[k - 2] : height(x, z - step)
    const north = j < steps ? p[k + 4] : height(x, z + step)
    const dx = (west - east) / (2 * step),
      dz = (south - north) / (2 * step)
    const q = 1 / Math.hypot(dx, 1, dz)
    n[k] = dx * q
    n[k + 1] = q
    n[k + 2] = dz * q
  }
  for (let t = 0; t <= steps; t++) {
    if (changed & 1) {
      shade(0, t)
      shade(1, t)
    }
    if (changed & 2) {
      shade(steps, t)
      shade(steps - 1, t)
    }
    if (changed & 4) {
      shade(t, 0)
      shade(t, 1)
    }
    if (changed & 8) {
      shade(t, steps)
      shade(t, steps - 1)
    }
  }
  // Repeat the four finished edges for both rows of the skirt.
  for (let face = 0; face < 4; face++) {
    const base =
      face === 0 ? 0 : face === 1 ? steps * stride : face === 2 ? 0 : steps
    const inc = face < 2 ? 1 : stride
    for (let i = 0; i <= steps; i++) {
      const a = 3 * (base + i * inc),
        b = 3 * (top + face * stride * 2 + i)
      for (let j = 0; j < 3; j++) n[b + j] = n[b + 3 * stride + j] = n[a + j]
    }
  }
  normal.needsUpdate = position.needsUpdate = true
  geometry.computeBoundingSphere()
  chunk.revision = ++terrain.revision
  return true
}
