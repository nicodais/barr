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
  for (let i = tile.progress || 0; i < end; i++) {
    const x = x0 + 2 * i
    for (let j = 0; j < stride; j++)
      data[i * stride + j] = ground(x, z0 + 2 * j)
  }
  tile.progress = end
  if (end === stride) {
    tile.heights = data
    tile.survey = null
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
  for (let i = tile.filled || 0; i < end; i++) {
    const x = x0 + 2 * i
    for (let j = 0; j < stride; j++) colour(data, i * stride + j, x, z0 + 2 * j)
  }
  tile.filled = end
  if (end === stride) {
    tile.tint = data
    tile.dye = null
    return data
  }
}
export function approach(terrain, x, z, ground, colour, clock = performance) {
  const allowance = terrain.pending.length > 1 ? 0.46 : 1.1
  const deadline = clock.now() + allowance
  const near = terrain.profile.lodDistances[0]
  const dx = x - (terrain.lookX ?? x),
    dz = z - (terrain.lookZ ?? z)
  terrain.lookX = x
  terrain.lookZ = z
  let distance = Infinity,
    pick
  for (const c of terrain.chunks.values()) {
    const u = c.cx * span + 64 - x,
      v = c.cz * span + 64 - z
    if (c.heights && c.tint) continue
    const toCollider = Math.max(Math.abs(u), Math.abs(v)) - 192
    const toMesh = Math.sqrt(u * u + v * v) - near
    const margin = c.heights ? toMesh : Math.min(toCollider, toMesh)
    if (margin > 55) continue
    const progress = (c.heights ? c.filled : c.progress) || 0
    const rank = margin - (u * dx + v * dz) * 0.024 - progress * 0.11
    if (rank < distance) {
      distance = rank
      pick = c
    }
  }
  if (!pick) return
  // A hard row cap also limits work in browsers with a coarse timer.
  const useColour = !!pick.heights
  for (let step = 0; step < 8; step++) {
    const ready = useColour
      ? pigments(pick, colour, 1)
      : heights(pick, ground, 1)
    if (ready || clock.now() >= deadline) break
  }
}
