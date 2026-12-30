// Thin leaves and blades turn into flashing single pixels at distance.
// Taper the submitted plant around its buried pivot, leaving its source
// pose intact for tyre marks, braking and the next (possibly closer) view.
// Squared projected span and distance keep the common cases sqrt-free.
export function plantScale(span2, d2, grass) {
  // Full detail within 8 m for tufts and 15 m for shrubs, even when the
  // phone is rendering at minimum resolution. Shrubs have a denser crown.
  const pixels = grass ? 4 : 3
  const span = Math.max(span2, grass ? 64 * 64 : 90 * 90)
  const cutoff = d2 * pixels * pixels
  if (span <= cutoff) return 0
  if (span >= cutoff * 4) return 1
  return Math.max(0.08, Math.sqrt(span / cutoff) - 1)
}
