// Rasterise once, when an outcrop is built. The lighting system can now
// walk across its roof as well as the ground, even outside the shadow camera.
// These samples share the same 4 m origin and spacing as the dune skyline.
export function summit(mesh, step = 4) {
  const geo = mesh.geometry
  const m = mesh.matrix.elements
  const pos = geo.attributes.position.array
  const idx = geo.index.array
  const p = new Float32Array(pos.length)
  let xmin = Infinity,
    xmax = -Infinity,
    zmin = Infinity,
    zmax = -Infinity
  for (let i = 0; i < p.length; i += 3) {
    const a = pos[i],
      b = pos[i + 1],
      c = pos[i + 2]
    const x = (m[0] * a + m[4] * b + m[8] * c + m[12]) / step
    const z = (m[2] * a + m[6] * b + m[10] * c + m[14]) / step
    p[i] = x
    p[i + 1] = m[1] * a + m[5] * b + m[9] * c + m[13]
    p[i + 2] = z
    xmin = Math.min(xmin, x)
    xmax = Math.max(xmax, x)
    zmin = Math.min(zmin, z)
    zmax = Math.max(zmax, z)
  }
  const x0 = Math.floor(xmin),
    z0 = Math.floor(zmin)
  const width = Math.ceil(xmax) - x0 + 1,
    height = Math.ceil(zmax) - z0 + 1
  const grid = new Float32Array(width * height).fill(-9999)
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3,
      b = idx[i + 1] * 3,
      c = idx[i + 2] * 3
    const ax = p[a],
      az = p[a + 2],
      ay = p[a + 1]
    const ux = p[b] - ax,
      uz = p[b + 2] - az
    const vx = p[c] - ax,
      vz = p[c + 2] - az
    const det = ux * vz - uz * vx
    if (Math.abs(det) < 1e-6) continue
    const i0 = Math.ceil(Math.min(ax, p[b], p[c])),
      i1 = Math.floor(Math.max(ax, p[b], p[c]))
    const j0 = Math.ceil(Math.min(az, p[b + 2], p[c + 2])),
      j1 = Math.floor(Math.max(az, p[b + 2], p[c + 2]))
    for (let z = j0; z <= j1; z++)
      for (let x = i0; x <= i1; x++) {
        const u = ((x - ax) * vz - vx * (z - az)) / det,
          v = (ux * (z - az) - (x - ax) * uz) / det
        if (u < 0 || v < 0 || u + v > 1) continue
        const k = (z - z0) * width + x - x0
        grid[k] = Math.max(
          grid[k],
          ay + u * (p[b + 1] - ay) + v * (p[c + 1] - ay),
        )
      }
  }
  return { x0, z0, width, height, grid }
}
export function addPeaks(heights, n, sx, sz, peaks) {
  if (!peaks) return
  for (const p of peaks) {
    const x = p.x0 - sx,
      z = p.z0 - sz
    if (x + p.width <= 0 || z + p.height <= 0 || x >= n || z >= n) continue
    const i1 = Math.min(p.width, n - x),
      j1 = Math.min(p.height, n - z)
    for (let j = Math.max(0, -z); j < j1; j++)
      for (let i = Math.max(0, -x); i < i1; i++) {
        const k = (j + z) * n + i + x
        heights[k] = Math.max(heights[k], p.grid[j * p.width + i])
      }
  }
}

// Estimate the fraction of sky blocked by nearby terrain. An opposed pair of
// taps cancels a constant slope. A loose ledge above a hollow darkens the
// foot of the wall, even with the sun almost directly overhead.
// The red channel follows long sun shadows. Green depends only on
// neighbouring heights, up to four samples away. On a tile change update
// that neighbourhood rather than revisiting every visible dune.
export function ambient(h, out, n, changes = null) {
  if (!changes) {
    out.fill(0)
    neighbourhood(h, out, n, 4, 4, n - 4, n - 4)
    return
  }
  const span = n / 8
  for (let index = 0; index < 64; index++) {
    if (!changes[index]) continue
    const x = (index % 8) * span,
      z = (index >> 3) * span
    // A new strip of tiles shares its four-sample neighbourhood.
    while (index % 8 !== 7 && changes[index + 1]) index++
    const end = ((index % 8) + 1) * span
    neighbourhood(
      h,
      out,
      n,
      Math.max(4, x - 4),
      Math.max(4, z - 4),
      Math.min(n - 4, end + 4),
      Math.min(n - 4, z + span + 4),
    )
  }
}
function neighbourhood(h, out, n, left, top, right, bottom) {
  for (let z = top; z < bottom; z++)
    for (let x = left; x < right; x++) {
      const i = z * n + x,
        y = h[i]
      if (y < -900) {
        out[i] = 0
        continue
      }
      const twice = 2 * y
      const near =
        Math.max(0, h[i + 1] + h[i - 1] - twice) +
        Math.max(0, h[i + n] + h[i - n] - twice)
      const far =
        Math.max(0, h[i - 4] + h[i + 4] - twice) +
        Math.max(0, h[i - 4 * n] + h[i + 4 * n] - twice)
      const slope =
        Math.max(0, h[i - n - 1] + h[i + n + 1] - twice) +
        Math.max(0, h[i - n + 1] + h[i + n - 1] - twice)
      const cover = Math.max(0, near * 0.73 + far * 0.19 + slope * 0.27 - 0.47)
      if (cover === 0) {
        out[i] = 0
        continue
      }
      const edge = Math.min(14, x - 4, z - 4, n - 5 - x, n - 5 - z) / 14
      out[i] = Math.round((edge * 255 * cover) / (cover + 3.5))
    }
}
