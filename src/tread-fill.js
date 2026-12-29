// A fine residual skin and a much quicker store of loose sand in the tread
// are distinct. Use distance over the footprint for replenishment. Locked
// tyres collect a narrow, shallow band instead of filling the whole tyre.
// After lift-off centrifugal shedding continues even with no fresh sand.
const unit = (v) => Math.min(1, Math.max(0, v))
export function treadFill(w, dt, contact) {
  const v = Math.abs(w.treadSpeed)
  const load = contact ? unit(w.press) : 0
  const softness = unit(w.loose) * load
  const speed = Math.abs(w.forward)
  const passing =
    Math.min(36, v) + (0.037 + 0.133 * unit(v * 0.4)) * Math.abs(w.side)
  const churn = unit(0.37 * w.spinSlip + 0.91 * w.bank + 0.4 * w.shed)
  const fill = softness * passing * (0.131 + 0.76 * churn)
  // Dry grains under the tread lugs are ejected as the casing flexes.
  // On firm ground friction polishes out the residue over several turns.
  const polish =
    load *
    (0.71 - 0.48 * softness) *
    (v + 0.23 * Math.abs(speed - v) + 0.042 * Math.abs(w.side))
  const lose = 0.013 * v * v + polish
  const sum = fill + lose
  if (sum < 1e-6) return w.fill
  return w.fill + (fill / sum - w.fill) * -Math.expm1(-dt * sum)
}
