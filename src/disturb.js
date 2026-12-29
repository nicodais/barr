// Deform only the matrices submitted for this frame. Both streamed
// vegetation layers read the same physical cut as the tyres. The cached
// source and the collision world are left untouched.
const sat = (t) => Math.min(1, Math.max(0, t))
const ease = (t) => t * t * (3 - 2 * t)
export function disturb(g, m, k, leaf, shadow = null, index = 0) {
  const x = m[k + 12],
    z = m[k + 14]
  const dx = x - g.renderPos.x,
    dz = z - g.renderPos.z
  if (dx * dx + dz * dz > 26 * 26) return false
  const i = Math.round(x * 4),
    j = Math.round(z * 4)
  const bed = g.terrain.surface
  const hit = bed.marks.get((32768 + i) * 65536 + j + 32768)
  if (!hit || hit.depth > -0.012 || !hit.packed) return false
  const time = (g.highlights?.state?.bedTime ?? bed.time) - hit.time
  if (time < 0 || time > 220) return false
  const sx = m[k],
    sy = m[k + 1],
    sz = m[k + 2]
  const width = Math.sqrt(sx * sx + sy * sy + sz * sz)
  const d = Math.hypot(hit.dx, hit.dz)
  if (!d || width < 0.01 || width > (leaf ? 1.08 : 0.398)) return false
  const strength = sat(0.28 + hit.packed * 0.83 - 0.2 * width)
  const ux = hit.dx / d,
    uz = hit.dz / d
  if (leaf) {
    // The upper stem springs back, but the base remains folded into
    // the compressed layer. No continuous sway when the player stops.
    const fall = ease(sat(time / 0.094))
    const rebound = 0.33 * ease(sat((time - 0.22) / 1.3))
    const f = strength * (fall - rebound)
    m[k + 4] = m[k + 4] * (1 - 0.73 * f) + ux * width * 0.77 * f
    m[k + 5] *= 1 - 0.93 * f
    m[k + 6] = m[k + 6] * (1 - 0.73 * f) + uz * width * 0.77 * f
    m[k + 13] += hit.depth * (0.62 + 0.25 * fall)
  } else {
    // A small stone rolls out towards the nearest shoulder. Use a
    // short ballistic arc and the tangent plane of the seated stone.
    const phase = sat(time / (0.17 + 0.178 * strength))
    const r = Math.sin(x * 43.8 + z * 26.12)
    const across = (x - i * 0.25) * uz - (z - j * 0.25) * ux
    const sign = across + 0.036 * r < 0 ? -1 : 1
    const side = sign * (0.185 + 0.107 * strength)
    const along = 0.109 + 0.068 * r
    const travel = (2 - phase) * phase * (0.5 + 0.58 * strength)
    const a = travel * (ux * along + uz * side),
      b = travel * (uz * along - ux * side)
    const rise = -(a * m[k + 4] + b * m[k + 6]) / Math.max(0.04, m[k + 5])
    const bounce = phase * (1 - phase) * (0.22 + 0.32 * strength)
    m[k + 12] += a
    m[k + 14] += b
    m[k + 13] += rise + bounce
    const spin = sign * travel * (1.73 + 0.8 * r)
    const cs = Math.cos(spin),
      sn = Math.sin(spin)
    m[k] = cs * sx + sn * sz
    m[k + 2] = cs * sz - sn * sx
    const ax = m[k + 8],
      az = m[k + 10]
    m[k + 8] = cs * ax + sn * az
    m[k + 10] = cs * az - sn * ax
    if (shadow) {
      shadow[index + 12] += a
      shadow[index + 14] += b
      shadow[index + 13] += rise
    }
  }
  return true
}
