import * as T from 'three/webgpu'
import { wadi, gates } from './wadi.js'

// Signed cross-track distance and low-cost gate shadows share a 512 KiB
// map. Keep them on the physical sand instead of drawing a ribbon above it.
export function wadiBed(g) {
  const size = 512
  const data = new Uint8Array(size * size * 2)
  for (let z = -256; z < 256; z++)
    for (let x = -256; x < 256; x++) {
      const r = x * x + z * z
      const d =
        r < 175 * 175 ? -16 : r > 254 * 254 ? 16 : wadi.side(x + 0.5, z + 0.5)
      data[2 * ((z + 256) * size + x + 256)] = Math.min(
        255,
        Math.max(0, Math.round(128 + 8 * d)),
      )
    }
  const map = new T.DataTexture(data, size, size, T.RGFormat)
  map.minFilter = map.magFilter = T.LinearFilter
  map.needsUpdate = true
  g.terrain.sand.uTrail = { value: map }
  const old = new T.Vector3()
  const shadows = (sun) => {
    if (old.distanceToSquared(sun) < 0.0025) return
    old.copy(sun)
    for (let j = 1; j < data.length; j += 2) data[j] = 0
    const opacity = Math.max(0, Math.min(1, (sun.y - 0.01) * 10))
    const len = 1 / Math.max(0.19, sun.y)
    // Soft projected silhouettes on devices without shadow maps. Rebuild
    // only for a change in time of day, never as the car moves.
    function line(a, b, strength) {
      const dx = b.x - a.x,
        dz = b.z - a.z
      const n = Math.ceil(Math.hypot(dx, dz) * 2) || 1
      for (let j = 0; j <= n; j++) {
        const x = a.x + (dx * j) / n + 255.5,
          z = a.z + (dz * j) / n + 255.5
        const u = Math.floor(x),
          v = Math.floor(z)
        for (let i = u; i <= u + 1; i++)
          for (let k = v; k <= v + 1; k++) {
            if (i < 0 || i >= size || k < 0 || k >= size) continue
            const f = 1 - ((i - x) ** 2 + (k - z) ** 2) * 0.74
            const id = (k * size + i) * 2 + 1
            data[id] = Math.max(data[id], strength * f * opacity)
          }
      }
    }
    const project = (p, h) => ({
      x: p.x - sun.x * len * h,
      z: p.z - sun.z * len * h,
    })
    if (opacity)
      gates.forEach(({ s, width }, i) => {
        const arch = i % 6 === 0
        for (const sign of [-1, 1]) {
          const base = wadi.point(s, sign * width)
          const end = wadi.point(s, sign * (width + 6.5))
          line(base, project(base, arch ? 6.32 : 4.8), 77)
          for (let r = 0; r <= 1; r += 0.2)
            line(project(base, r), project(end, r), 123)
        }
        if (arch)
          for (let r = 5.1; r <= 6.32; r += 0.12) {
            line(
              project(wadi.point(s, -width), r),
              project(wadi.point(s, width), r),
              110,
            )
          }
      })
    map.needsUpdate = true
  }
  const update = g.rig.update.bind(g.rig)
  g.rig.update = (time, dir, position, eye) => {
    shadows(dir)
    update(time, dir, position, eye)
  }
}
