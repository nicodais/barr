import {
  DataTexture,
  DoubleSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
} from 'three/webgpu'
import { hash } from './expedition-art-mesh.js'

// One small, tiling linear-colour map for concrete, faded paint and metal.
// Vertical weather streaks below the paint pits break up long flat faces.
// No new normal lookup, environment map or on-frame texture update.
let scuffs
function patina() {
  const n = 128,
    pixels = new Uint8Array(n * n * 4)
  function field(x, y, columns, rows) {
    const a = (x * columns) / n,
      b = (y * rows) / n
    const i = Math.floor(a),
      j = Math.floor(b)
    const u = a - i,
      v = b - j
    const level = (k) => {
      const l = 131 * (k % rows)
      return hash(23 + l + i) * (1 - u) + hash(23 + l + ((i + 1) % columns)) * u
    }
    return level(j) * (1 - v) + level(j + 1) * v
  }
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = n * y + x
      const grain = hash(i + 114)
      const wash = field(x, y, 8, 8)
      const streak = field(x, y, 64, 4)
      const pit = Math.max(0, 0.64 - grain - 0.69 * wash - 0.4 * streak)
      const dirt =
        0.095 * (1 - grain) + 0.24 * (1 - wash) + 0.16 * (1 - streak) + pit
      pixels[4 * i] = 255 - 160 * dirt
      pixels[4 * i + 1] = 255 - 198 * dirt
      pixels[4 * i + 2] = 255 - 220 * dirt
      pixels[4 * i + 3] = 255
    }
  const tex = new DataTexture(pixels, n, n)
  tex.magFilter = LinearFilter
  tex.minFilter = LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.wrapT = tex.wrapS = RepeatWrapping
  tex.needsUpdate = true
  return tex
}
export function steelwork(standard, add, floor) {
  const material = standard({
    map: (scuffs ??= patina()),
    metalness: 0.22,
    roughness: 0.71,
    side: DoubleSide,
  })
  return (batch, name, range) => {
    const { xyz, rgb, uv } = batch
    for (let i = 0, j = 0; i < xyz.length; i += 3, j += 2) {
      const x = xyz[i],
        y = xyz[i + 1],
        z = xyz[i + 2]
      uv[j] = x * 0.56 - z * 0.044
      uv[j + 1] = y * 0.51 + z * 0.37
      const rise = y - floor(x, z)
      const weight =
        0.38 + 0.62 * Math.max(0, Math.min(1, (rise + 0.08) * 0.79))
      rgb[i] *= weight
      rgb[i + 1] *= weight
      rgb[i + 2] *= weight
    }
    return add(batch, material, name, range)
  }
}
