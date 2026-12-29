// Only reject an object if one entire transverse row of the current,
// stitched terrain mesh hides its bounding sphere. Project a box around
// the sphere onto that plane. No ray marching, no GPU readback, and no
// approximating a crest by the procedural surface of an unloaded tile.
export function behindDune(terrain, eye, point, radius) {
  const dx = point.x - eye.x,
    dz = point.z - eye.z
  const alongX = Math.abs(dx) > Math.abs(dz)
  const forward = alongX ? dx : dz
  const lateral = alongX ? dz : dx
  const x = alongX ? eye.x : eye.z,
    z = alongX ? eye.z : eye.x
  const d = Math.abs(forward)
  if (d < Math.max(33, 2 * radius + 12) || !terrain?.chunks) return false
  const ceiling = point.y - eye.y + radius
  const slope = ceiling / (ceiling > 0 ? d - radius : d + radius)
  const spread = (radius * (1 + Math.abs(lateral) / d)) / (d - radius)
  for (let i = 0; i < 3; i++) {
    const t = i === 0 ? 0.5 : i === 1 ? 0.23 : 0.74
    const cx = Math.floor((x + forward * t) / 128)
    const cz = Math.floor((z + lateral * t) / 128)
    const key = alongX ? cx + ',' + cz : cz + ',' + cx
    const mesh = terrain.chunks.get(key)?.mesh
    if (!mesh?.visible) continue
    const g = mesh.geometry,
      n = g.userData.resolution
    if (!n) continue
    const grid = n / 128
    const row = Math.round((x + forward * t - 128 * cx) * grid)
    const s = (128 * cx + row / grid - x) / forward
    const depth = d * s
    if (depth < 6 || depth >= d - radius) continue
    const axis = (z - 128 * cz + s * lateral) * grid,
      half = depth * spread * grid
    const left = Math.floor(axis - half),
      right = Math.ceil(axis + half)
    // Defer when a border crosses a missing or differently stitched tile.
    if (left < 0 || right > n) continue
    const y = eye.y + slope * depth + 1.9
    const data = g.attributes.position.array
    let j = left
    for (; j <= right; j++) {
      const k = alongX ? row * (n + 1) + j : j * (n + 1) + row
      if (!(data[k * 3 + 1] > y)) break
    }
    if (j > right) return true
  }
  return false
}
