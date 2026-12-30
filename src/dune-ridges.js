// Crosswind stations and the intercepts of the windward and lee faces at
// Lahbab's reference line, in metres. The intersection curves down to a
// saddle, then follows the long outer horn around a shaded slipface.
// Al Badayer's tall dune carries timed runs with recorded world heights.
// Keep the original surface there and on all dedicated event courses.
const lahbab = [
  [-430, -75, -14],
  [-338, -24, 21],
  [-258, 15, 51],
  [-176, 58, 86],
  [-128, 81, 105],
  [-102, 94, 102],
  [-58, 117, 117],
  [-32, 131, 122],
  [-14, 134, 129],
  [0, 135, 135],
  [36, 121, 147],
  [90, 92, 125],
  [112, 94, 134],
  [144, 93, 147],
  [172, 80, 159],
  [222, 53, 180],
  [276, 24, 167],
  [342, -10, 144],
  [420, -51, 112],
  [512, -99, 73],
]

// Linear faces keep the lateral grade within the authored limits.
// Smooth the joins once in two short passes at the heightfield spacing.
// Each query then only interpolates a single pair of adjacent stations.
function section(rows) {
  const table = new Float32Array(rows.at(-1)[0] - rows[0][0] + 2)
  let j = 0
  for (let i = 1; i < rows.length; i++) {
    const [s, a, b] = rows[i - 1],
      [end, c, d] = rows[i]
    for (let u = s; u < end; u += 2) {
      const t = (u - s) / (end - s)
      table[j++] = a + (c - a) * t
      table[j++] = b + (d - b) * t
    }
  }
  table[j] = rows.at(-1)[1]
  table[j + 1] = rows.at(-1)[2]
  const tmp = new Float32Array(table.length)
  for (let pass = 0; pass < 2; pass++) {
    tmp.set(table)
    for (let k = 10; k < table.length - 10; k++) {
      let h = 0
      for (let d = -10; d <= 10; d += 2) h += tmp[k + d]
      table[k] = h / 11
    }
  }
  return table
}

export function duneRidge(region) {
  if (region.id !== 'lahbab') return null
  const dune = region.greatDune
  const rows = lahbab
  const wind = 0.432,
    lee = 0.603
  const start = rows[0][0]
  const table = section(rows)
  const ca = Math.cos(dune.bearing),
    sa = Math.sin(dune.bearing)
  return (x, z, base) => {
    const dx = x - dune.x,
      dz = z - dune.z
    const q = -sa * dx + ca * dz
    if (q < -372 || q > 356) return base ?? 0
    // Let the sand fan out with the prevailing wind across the lower apron.
    const run = Math.max(0, -q - 30)
    const s = ca * dx + sa * dz + run * run * 0.00038
    // Check after subtracting the origin. Rotation can round a coordinate
    // just inside the horn up to the final pair, which has no neighbour.
    const n = s - start
    if (n <= 0 || n >= table.length - 2) return base ?? 0
    const i = (n | 0) & ~1,
      t = (n - i) * 0.5
    const a = table[i] + t * (table[i + 2] - table[i]) + wind * q
    const b = table[i + 1] + t * (table[i + 3] - table[i + 1]) - lee * q
    // Round the knife edge just enough to give the wheels a continuous
    // transition. Blend into the pre-existing smaller dunes at the foot.
    const edge = Math.max(0, 7 - Math.abs(a - b))
    const face = Math.min(a, b) - (edge * edge) / 28
    // Roll the short horn away from the flat starting area. Its slope
    // must taper before the separate spawn blend starts at 75 metres.
    const flank = 0.66 * (s + 246)
    const arm = Math.max(0, 28 - Math.abs(face - flank))
    const h = Math.min(face, flank) - (arm * arm) / 112
    if (base === undefined) return Math.min(1, Math.max(0, (h - 30) / 100))
    const apron = Math.max(0, 16 - Math.abs(h - base))
    return Math.max(h, base) + (apron * apron) / 64
  }
}
