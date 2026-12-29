// Sheltered pockets of loose sand. Pressure and forward momentum change
// flotation independently of the surface's spatial grain variation.
const unit = (v) => Math.min(1, Math.max(0, v))
export function hollow(x, z) {
  const q =
    Math.sin(0.056 * x + 0.121 * z) +
    0.64 * Math.sin(0.177 * x - 0.062 * z) +
    0.44 * Math.cos(0.113 * x + 0.076 * z)
  const t = unit((q - 0.55) / 1.21)
  return t * t * (3 - 2 * t)
}
export function yieldDepth(field, speed, psiScale, packed) {
  const float = unit(speed / 23)
  const pressure = unit((psiScale - 0.3) / 0.7)
  return (
    field * (1 - 0.82 * packed) * (1 - 0.79 * float) * (0.47 + 0.53 * pressure)
  )
}
// The patch uses a fixed diagonal. Interpolate inside one face to avoid
// blending a sharp edge away at the transition between dunes.
export function crown(bed, x, z) {
  const a = (x - bed.cx) * 0.5 + 12,
    b = (z - bed.cz) * 0.5 + 12,
    h = bed.patchY
  if (!h || !(a >= 0 && b >= 0 && a < 24 && b < 24)) return -Infinity
  const i = a | 0,
    j = b | 0,
    k = i * 25 + j,
    u = a - i,
    v = b - j
  return u > v
    ? h[k] * (1 - u) + h[k + 25] * (u - v) + h[k + 26] * v
    : h[k] * (1 - v) + h[k + 1] * (v - u) + h[k + 26] * u
}
// Skid plates skim the centre of a convex break between the axles.
// Opposition is evaluated in the chassis tangent plane. A vertical
// impact alone cannot create a forward impulse.
export function scrapeChassis(car, bed, soil, v, up, J, dt) {
  if (!bed.patchY || car.tuning.mass < 400 || up.y < 0.44) return
  const p = car.position
  const clearance = (p.y - crown(bed, p.x, p.z)) * up.y
  const contact = unit(
    (0.78 + Math.min(0.05, soil.heave * 0.5) - clearance) / 0.145,
  )
  if (!contact) return
  const normal = v.x * up.x + v.y * up.y + v.z * up.z
  const x = v.x - up.x * normal,
    y = v.y - up.y * normal,
    z = v.z - up.z * normal
  const speed = Math.hypot(x, y, z)
  const force = car.tuning.mass * contact * Math.min(3.45, speed * 1.15)
  const scale = (force * dt) / Math.max(0.01, speed)
  J.x -= scale * x
  J.y -= scale * y
  J.z -= scale * z
  soil.work += force * speed
  soil.belly = Math.max(soil.belly, contact * unit(speed / 4))
}
