import { Vector3 } from 'three/webgpu'
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))
function fade(low, high, v) {
  const x = clamp((v - low) / (high - low), 0, 1)
  return x * x * (3 - 2 * x)
}

// Closest distance of two finite line segments. Directions are unit vectors.
// 'gap' points from the player's centre toward the other vehicle's centre.
export function gapBetween(gap, u, a, b, v, r) {
  const c = u.dot(v),
    d = gap.dot(u),
    e = gap.dot(v)
  const det = 1 - c * c
  let s = clamp(det > 1e-10 ? (d - c * e) / det : d, a, b)
  const t = clamp(c * s - e, -r, r)
  s = clamp(d + c * t, a, b)
  const x = gap.x + v.x * t - u.x * s
  const y = gap.y + v.y * t - u.y * s
  const z = gap.z + v.z * t - u.z * s
  return Math.sqrt(x * x + y * y + z * z)
}

// Measure the nose of a pickup crossing the chase camera at an angle.
export function rivalClearance() {
  const body = new Vector3(),
    ray = new Vector3(),
    other = new Vector3(),
    gap = new Vector3()
  let far = 0,
    r = 1.39
  return {
    begin(camera, position, rotation, shape) {
      body.set(0, 0, 1).applyQuaternion(rotation)
      r = shape === 'moto' ? 0.86 : shape === 'buggy' ? 1.08 : 1.39
      ray.subVectors(camera.position, position)
      far = ray.length()
      if (far > 1e-6) ray.multiplyScalar(1 / far)
    },
    visibility(player, p, index, solid = false) {
      gap.subVectors(p.position, player)
      other.set(0, 0, 1).applyQuaternion(p.rotation)
      const half = index === 2 ? 1.03 : 1.43
      if (solid) {
        if (far < 0.1 || gap.dot(ray) <= 0) return 1
        const near = gapBetween(gap, ray, 0, far, other, half)
        return 0.39 + 0.61 * fade(0.83, 1.83, near)
      }
      const clearance = gapBetween(gap, body, -r, r, other, half)
      const overlap = fade(1.18, 2.61, clearance)
      if (overlap === 0 || far < 0.1) return overlap
      const near = gapBetween(gap, ray, 0, far, other, half)
      return Math.min(overlap, fade(1.29, 2.66, near))
    },
  }
}
