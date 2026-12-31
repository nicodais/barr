// Translucent shadows in the vehicle's sun projection. Store extinction and
// two moments of optical depth in the spare channels of the 96² silhouette.
// Use a wider frustum for dust. Moments distinguish a sun-facing surface
// in front of a plume from the ground behind it across steep dune faces.
const sat = (x) => Math.min(1, Math.max(0, x))
const ease = (x) => x * x * (3 - 2 * x)
const span = 36
export function plumeMap(g, n, bytes, h, v) {
  const mass = new Float32Array(n * n),
    first = new Float32Array(n * n),
    second = new Float32Array(n * n)
  const cells = new Uint16Array(n * n)
  // Only the outer nine texels fade. Cache the fixed border distances,
  // preserving full precision for opacity before the final byte rounding.
  const border = new Uint8Array(n * n)
  const opacity = Float64Array.from(
    { length: 10 },
    (_, d) => 255 * ease(sat((d - 1) * 0.13)),
  )
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++)
      border[y * n + x] = Math.min(9, x, y, n - 1 - x, n - 1 - y)
  const p = g.renderPos,
    sun = g.sunDir
  let count = 0,
    k = 0
  const plume = {
    disabled: false,
    scale: 0,
    update() {
      const previous = count
      for (let i = 0; i < count; i++) {
        const j = cells[i]
        mass[j] = first[j] = second[j] = 0
        bytes[4 * j + 1] = bytes[4 * j + 2] = bytes[4 * j + 3] = 0
      }
      count = 0
      plume.scale = 0
      // The original clock uses the same light for a rising moon.
      const daylight =
        1 - ease(sat(((g.timeOfDay?.state?.night || 0) - 0.14) / 0.35))
      const data = g.highlights?.active ? plume.replay : g.dust
      if (
        !data ||
        !daylight ||
        plume.disabled ||
        sun.y < 0.018 ||
        g.choosing ||
        !h.w
      )
        return previous > 0
      const factor = 1 / (span * Math.sqrt(h.x * h.x + h.y * h.y + h.z * h.z))
      if (!isFinite(factor)) return previous > 0
      k = n * factor
      const pos = data.positions,
        r = data.sizes,
        a = data.alphas,
        d = data.geometry?.attributes.aDense?.array
      const fade = daylight * ease(sat((sun.y - 0.018) * 10))
      for (let i = 0; i < data.activeLimit; i++) {
        if (a[i] < 0.006 || r[i] < 0.02 || data.lifetimes?.[i] <= 0) continue
        const x = pos[3 * i] - p.x,
          y = pos[3 * i + 1] - p.y,
          z = pos[3 * i + 2] - p.z
        const u = (h.x * x + h.y * y + h.z * z) * k + 0.5 * (n - 1)
        const w = (v.x * x + v.y * y + v.z * z) * k + 0.5 * (n - 1)
        const t = sun.x * x + sun.y * y + sun.z * z
        const depth = sat((17.8 - Math.abs(t)) * 0.25)
        if (depth <= 0) continue
        // Project the same soft volume as the dust shader. Avoid single-pixel
        // fireflies by widening subpixel sources while preserving their mass.
        const size = (r[i] * n) / span
        const rr = size * size * 0.27
        const radius = Math.sqrt(rr + 1.67),
          ir = 1 / (rr + 1.67)
        const density = d?.[i] ?? 0.92
        const alpha = depth * fade * a[i] * rr * ir * (0.18 + 0.64 * density)
        if (alpha < 0.002) continue
        const x0 = Math.max(2, Math.ceil(u - radius)),
          x1 = Math.min(n - 3, Math.floor(u + radius))
        const y0 = Math.max(2, Math.ceil(w - radius)),
          y1 = Math.min(n - 3, Math.floor(w + radius))
        const spread = t * t + r[i] * r[i] * 0.052
        for (let b = y0; b <= y1; b++) {
          const q = 1 - (b - w) * (b - w) * ir
          for (let l = x0; l <= x1; l++) {
            const e = q - (l - u) * (l - u) * ir
            if (e <= 0) continue
            const j = b * n + l
            const a0 = alpha * e * e
            if (mass[j] === 0) cells[count++] = j
            mass[j] += a0
            first[j] += a0 * t
            second[j] += a0 * spread
          }
        }
      }
      for (let i = 0; i < count; i++) {
        const j = cells[i]
        const m = mass[j]
        const dark = Math.round((opacity[border[j]] * m) / (1.27 + m))
        if (!dark) continue // Already cleared, including both moments.
        const z = first[j] / m
        const sigma = Math.sqrt(0.046 + Math.max(0, second[j] / m - z * z))
        bytes[4 * j + 1] = dark
        bytes[4 * j + 2] = Math.round(dark * (0.5 + z / 36))
        bytes[4 * j + 3] = Math.round(dark * Math.min(1, sigma / 6))
      }
      if (count) plume.scale = factor
      return previous > 0 || count > 0
    },
    light(x, y, z) {
      if (!count) return 1
      const u = (h.x * x + h.y * y + h.z * z) * k + 0.5 * (n - 1)
      const w = (v.x * x + v.y * y + v.z * z) * k + 0.5 * (n - 1)
      if (u < 1 || w < 1 || u >= n - 2 || w >= n - 2) return 1
      // Evaluate moments without 8-bit packing for airborne parcels.
      const i = u | 0,
        j = w | 0
      const a = u - i,
        b = w - j,
        o = i + j * n
      const strength = interp(mass, o, a, b)
      if (strength < 0.004) return 1
      const t = interp(first, o, a, b) / strength
      const spread =
        0.046 + Math.max(0, interp(second, o, a, b) / strength - t * t)
      const offset = t - (sun.x * x + sun.y * y + sun.z * z)
      const f = ease(sat(0.5 + (0.3 * offset) / Math.sqrt(spread)))
      const edge = Math.min(u, n - 1 - u, w, n - 1 - w)
      return (
        1 -
        ((0.67 * f * strength) / (1.27 + strength)) *
          ease(sat((edge - 1) * 0.13))
      )
    },
  }
  function interp(d, k, x, y) {
    return (
      (d[k] * (1 - x) + d[k + 1] * x) * (1 - y) +
      (d[k + n] * (1 - x) + d[k + n + 1] * x) * y
    )
  }
  return plume
}

export const transmission = `fn cloudShadow(field:vec3f,s:f32,distance:f32,slope:f32,mountain:f32)->f32{
 let mass=field.x;
 let inverseMass=1./max(.001,mass);
 let depth=36.*field.y*inverseMass-18.;
 let sigma=max(.24,6.*field.z*inverseMass);
 let back=smoothstep(-1.7,1.7,(depth-s)/sigma);
 let fade=1.-smoothstep(15.,23.,distance);
 let sunlit=smoothstep(.002,.205,slope)*(1.-mountain);
 return 1.-.52*mass*back*sunlit*fade;
}`
