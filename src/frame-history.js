// Measure scheduled driving frame intervals before the simulation's 250 ms
// safety clamp. A circular window keeps this separate from the short-term
// auto-resolution controller. No network, persistence or render readback.
export function frameHistory() {
  const ring = new Float64Array(2048)
  const sorted = new Float64Array(ring.length)
  let start = 0,
    count = 0,
    sum = 0,
    skip = true,
    tier
  function push(g, ms, hidden) {
    if (
      hidden ||
      g.choosing ||
      g.paused ||
      g.photo?.active ||
      g.highlights?.active ||
      !Number.isFinite(ms) ||
      ms <= 0
    ) {
      skip = true
      return
    }
    if (g.tier !== tier) {
      start = count = sum = 0
      tier = g.tier
      skip = true
    }
    if (skip) {
      skip = false
      return
    }
    while (
      count &&
      (count === ring.length || sum + ms - ring[start] >= 12000)
    ) {
      sum -= ring[start]
      start = (start + 1) & 2047
      count--
    }
    ring[(start + count) & 2047] = ms
    count++
    sum += ms
  }
  function read() {
    if (!count) return null
    for (let i = 0; i < count; i++) sorted[i] = ring[(start + i) & 2047]
    const values = sorted.subarray(0, count)
    values.sort()
    const p95 = values[Math.ceil(0.95 * count) - 1]
    return {
      count,
      span: sum,
      fps: (count * 1000) / sum,
      p95,
      max: values[count - 1],
    }
  }
  return { push, read }
}
