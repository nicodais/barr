// A slow replay still encodes at normal wall-clock speed. Keep the same
// eight-second output budget and frame the driver's selected moment.
// Close to either endpoint, slide the window inward before shortening it.
export function clipWindow(history, time, pace) {
  const a = history.from,
    b = history.to
  const span = Math.min(b - a, 8 * pace)
  const start = Math.max(a, Math.min(b - span, time - span * 0.5))
  return { from: start, to: Math.min(b, start + span), pace }
}
