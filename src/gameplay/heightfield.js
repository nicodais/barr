// A 128 m tile has 65² shared height samples. Crossing a tile boundary
// can require three new Rapier heightfields in a single simulation frame.
// Prepare the nearest strips progressively on the existing tile records.
// Only completed arrays are exposed to meshes and collision queries.
import { tileSize as span } from './world.js'
export const stride = 65,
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
