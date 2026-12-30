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
    // Keep a single two-metre grid even when a station lies between samples.
    for (let u = rows[0][0] + j; u < end; u += 2) {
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

// Lahbab's run to the first gate faces across the wind. Stations measure
// lateral offset, distance from the launch and crest height in metres.
function fan(wind, lee, rows) {
  // Two height intercepts at each station. Linear interpolation between
  // their smoothed values keeps both slopes finite right around the horns.
  const strip = section(rows.map(([s, d, h]) => [s, h - wind * d, h + lee * d]))
  const start = rows[0][0]
  return (s, d, bed) => {
    const n = s - start
    if (n <= 0 || n >= strip.length - 2) return bed
    const i = (n | 0) & ~1,
      t = (n - i) * 0.5
    const a = strip[i] + (strip[i + 2] - strip[i]) * t + wind * d
    if (a <= bed - 9) return bed
    const b = strip[i + 1] + (strip[i + 3] - strip[i + 1]) * t - lee * d
    if (b <= bed - 9) return bed
    // Round the lip, then blend into the undisturbed floor.
    const rim = Math.max(0, 10 - Math.abs(a - b))
    const h = Math.min(a, b) - (rim * rim) / 40
    const toe = Math.max(0, 9 - Math.abs(h - bed))
    return Math.max(bed, h) + (toe * toe) / 36
  }
}
function launchDunes() {
  const west = fan(0.39, 0.515, [
    [-240, 134, -10],
    [-166, 116, 32],
    [-144, 110, 44],
    [-123, 98, 51],
    [-99, 90, 59],
    [-84, 90, 56],
    [-70, 87, 50],
    [-52, 82, 39],
    [38, 82, -10],
  ])
  const east = fan(0.39, 0.53, [
    [-42, 69, -10],
    [46, 69, 38],
    [72, 76, 50],
    [102, 92, 55],
    [133, 113, 52],
    [173, 135, 42],
    [201, 134, 48],
    [232, 135, 39],
    [270, 152, 25],
    [340, 157, -10],
  ])
  const inner = fan(0.43, 0.55, [
    [-251, 206, -10],
    [-201, 211, 15],
    [-165, 206, 29],
    [-128, 197, 38],
    [-109, 205, 36],
    [-84, 223, 29],
    [-62, 230, 18],
    [-1, 234, -14],
  ])
  const outer = fan(0.42, 0.54, [
    [-5, 283, -10],
    [65, 280, 24],
    [99, 274, 41],
    [147, 258, 51],
    [187, 265, 47],
    [237, 300, 35],
    [271, 313, 43],
    [322, 321, 59],
    [378, 300, 47],
    [459, 286, 19],
    [515, 268, -10],
  ])
  const hook = fan(0.4, 0.5, [
    [-166, 388, -10],
    [-64, 380, 27],
    [-26, 379, 39],
    [15, 378, 50],
    [48, 383, 61],
    [78, 389, 64],
    [107, 404, 56],
    [145, 411, 41],
    [191, 398, 25],
    [264, 385, -10],
  ])
  const back = fan(0.405, 0.54, [
    [-252, 564, -10],
    [-180, 564, 29],
    [-124, 563, 48],
    [-91, 536, 52],
    [-58, 509, 59],
    [-26, 496, 69],
    [7, 501, 75],
    [45, 519, 73],
    [91, 540, 62],
    [141, 551, 56],
    [206, 558, 29],
    [304, 561, -10],
  ])
  const axis = Math.sqrt(0.75)
  return (x, z, bed) => {
    const dx = x + 44,
      dz = z + 424
    const d = -axis * dx - 0.5 * dz
    const s = 0.5 * dx - axis * dz
    // The last gate returns behind the western shoulder, below its toe.
    if (d <= 0 || d + 0.8 * s < -64) return bed
    if (d > 195 && d < 540) {
      // Follow the outside of the left turn into gate four.
      const u = Math.min(1, (0.83 * s + 0.56 * d - 178) / 60)
      if (u > 0) bed += (hook(s, d, bed) - bed) * u * u * (3 - 2 * u)
    }
    if (d > 401) return back(s, d, bed)
    // Preserve the straight and opening bend through all three medal
    // recordings. Ease the shoulders in beyond the sliding room.
    let side = Math.abs(s)
    if (s < 0) side -= Math.max(0, d - 147) * 0.16 + Math.max(0, d - 245) * 0.53
    const t = Math.min(1, (side - 36) / 35)
    if (t <= 0) return bed
    let h = bed
    if (d < 250) h = s < 0 ? west(s, d, bed) : east(s, d, bed)
    if (d > 70) h = s < 0 ? inner(s, d, h) : outer(s, d, h)
    return bed + (h - bed) * t * t * (3 - 2 * t)
  }
}

export function duneRidge(region) {
  if (region.id !== 'lahbab') return null
  const banks = launchDunes()
  const dune = region.greatDune
  const rows = lahbab
  const wind = 0.432,
    lee = 0.603
  const start = rows[0][0]
  const table = section(rows)
  const ca = Math.cos(dune.bearing),
    sa = Math.sin(dune.bearing)
  return (x, z, base) => {
    // South of the main summit. Only height samples need the extra
    // banks. The presence query is for the flagged climb alone.
    if (z < -300 && x < 60) {
      if (base === undefined) return 0
      if (x < -700 || z < -1020) return base
      return banks(x, z, base)
    }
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
