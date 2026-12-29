import { Uint16BufferAttribute } from 'three/webgpu'
function fade(lo, hi, x) {
  const v = Math.min(1, Math.max(0, (x - lo) / (hi - lo)))
  return v * v * (3 - 2 * v)
}
// Bake a two-channel mask shared across all four tyres at each level of
// detail. Depth is measured from the moulded carcass, so the polished
// outer tread faces remain dark while the grooves hold the new deposit.
// Positions are wheel-local: no texture coordinates or runtime noise.
export function rubberMask(geometry) {
  if (geometry.hasAttribute('rubberMask')) return
  const { position: p } = geometry.attributes
  const mask = new Uint16Array(p.count * 2)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const r = Math.hypot(y, z),
      a = Math.abs(x)
    const ring = 0.414 - 0.668 * x * x - 1.92 * Math.max(0, a - 0.087) ** 2
    const shoulder = fade(0.254, 0.397, r)
    const land = fade(0.0004, 0.009, r - ring)
    const grain =
      0.79 +
      0.113 * Math.cos(111 * y - 164 * z + 83 * x) +
      0.086 * Math.sin(299 * x + 73 * z - 274 * y)
    const edge = fade(0.322, 0.403, r)
    const lug = 1 - 0.885 * land
    mask[i * 2] = Math.round(65535 * grain * shoulder * (0.74 + 0.26 * lug))
    mask[i * 2 + 1] = Math.round(65535 * grain * edge * lug)
  }
  geometry.setAttribute('rubberMask', new Uint16BufferAttribute(mask, 2, true))
}
