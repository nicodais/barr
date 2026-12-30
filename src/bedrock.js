// Four sections through the windward toe, inclined beds and eroded crown.
// Width, cap radius, dip, iron staining and relative summit height. Match
// the region order in geology.js. Keep the joint planes through all beds.
const profiles = [
  [0.67, 0.54, 0.14, 0.3, 0.52], // Liwa, low calcrete shelves
  [0.57, 0.41, 0.46, 0.13, 1.18], // Fossil Rock, tilted pale limestone
  [0.52, 0.34, 0.37, 0.65, 0.84], // Al Badayer, narrow red ribs
  [0.61, 0.44, 0.34, 0.86, 0.72], // Lahbab, long iron-stained ledges
]
const clamp = (x) => Math.max(0, Math.min(1, x))
const tau = Math.PI * 2
function directionsFor(count) {
  return Array.from({ length: count }, (_, i) => {
    const a = (i * tau) / count,
      x = Math.cos(a),
      z = Math.sin(a)
    // Intersect the radial edge with the planes of a softened rectangular
    // block. The bevel survives when the middle shelves are decimated.
    return [a, x, z, 1 / Math.sqrt(Math.sqrt(x ** 4 + z ** 4))]
  })
}
const full = directionsFor(60)
const compact = directionsFor(48)
// Keep an undercut, a shoulder and a lip in all five beds on touch
// devices. The buried apron and the four crown rings stay intact.
const rows = [
  0, 1, 2, 3, 4, 6, 7, 8, 10, 11, 12, 14, 15, 16, 18, 19, 20, 22, 23, 24, 25,
  26,
]
// Both drawing ranges keep the abrupt change in grade at each lip.
const beds = [0, 0.118, 0.319, 0.527, 0.669, 0.9]
const cuts = [0.11, 0.62, 0.87, 1]
const crown = [0.939, 0.974, 0.992, 1]
const roll = [0.94, 0.78, 0.51, 0.23]

export function bedrock(
  position,
  color,
  radius,
  height,
  seed,
  hash,
  stone,
  style,
  bank,
  sectors = 60,
) {
  const directions = sectors === 48 ? compact : full
  const columns = sectors + 1
  const count = sectors === 48 ? rows.length : 27
  const [width, ledge, dip, stain, relief] = profiles[style] || profiles[3]
  const rand = (i) => hash(seed, i, 861)
  const wide = width + 0.22 * (rand(17) - 0.4)
  const split = rand(6) * tau
  const seam = rand(5) * tau
  const long = 1.064 + 0.13 * rand(11)
  const cap = ledge + 0.21 * (rand(3) - 0.48)
  const lean = (rand(30) - 0.5) * 0.28
  const slope = (rand(31) < 0.5 ? -1 : 1) * dip * (0.64 + rand(32) * 0.74)
  // Broad wind-scoured shelves in Liwa give way to deeper joints in
  // the Hajar foothills. Keep some tall spurs along each ridgeline.
  const h = Math.min(height, radius * relief) * (0.77 + 0.34 * rand(33))
  const shear = (rand(18) - 0.5) * 0.25
  const joints = Array.from({ length: 5 }, (_, b) => {
    const hard = rand(71 + b)
    const top = b === 4 ? beds[5] : beds[b + 1] + (rand(83 + b) - 0.5) * 0.066
    return { hard, top }
  })
  const layers = Array.from({ length: 27 }, (_, j) => {
    if (j <= 2)
      return [
        0,
        j === 0 ? 1.13 : j === 1 ? 1.01 : 0.873,
        j === 0 ? 0.46 : 0.96,
        0,
      ]
    if (j >= 23) return [crown[j - 23], cap * roll[j - 23], 1.14, 0]
    const b = (j - 3) >> 2,
      id = (j - 3) % 4
    const { hard, top } = joints[b]
    const bottom = b === 0 ? 0 : joints[b - 1].top
    const t = bottom + (top - bottom) * cuts[id]
    const setback = (0.018 + hard * 0.035) * [-1, -0.34, 0.55, 0.46][id]
    // Talus fans out at the foot. The upper sandstone has longer, more
    // nearly vertical walls and a particularly resistant cap.
    const side =
      cap +
      (0.726 - cap) * (1 - t / 0.9) +
      0.147 * Math.max(0, 1 - t * 3.45) ** 2
    const tone =
      0.978 + 0.103 * hard + [-0.146, -0.026, 0.039, 0.079][id] * hard
    return [t, side, tone, setback]
  })
  for (let i = 0; i <= sectors; i++) {
    const k = i % sectors
    const [a, x, z, edge] = directions[k]
    // Two distinct sets of joints cross the formation. A cleft erodes
    // down from the crest while the vertical cracks continue to the base.
    const cleft = Math.max(0, Math.cos(a - split)) ** 16
    const crack = Math.max(0, Math.sin(a * 3 + seam)) ** 26
    const worn =
      0.926 +
      0.067 * Math.sin(3 * a + split) +
      0.047 * Math.sin(7 * a + seam) +
      0.016 * Math.cos(13 * a + seam) +
      0.018 * (rand(200 + k) - 0.5)
    const fissure =
      Math.max(0, Math.cos(4 * a + split + 0.33 * Math.sin(a + seam))) ** 21
    const along = long * (x + shear * z),
      across = z * wide
    // Keep the flared, buried skirt inside the protected driving line.
    const scale = Math.min(
      1.12 / Math.hypot(along, across),
      (0.35 + 0.65 * edge) * (worn - 0.128 * crack - 0.105 * fissure),
    )
    const streak =
      0.28 * crack +
      0.19 * cleft +
      0.18 * fissure +
      0.04 * Math.sin(7 * a + split)
    const loss = 0.32 * cleft + 0.11 * crack + 0.105 * fissure
    const slopeY =
      1 + 0.032 * Math.sin(2 * a + seam) + 0.019 * Math.cos(5 * a + split)
    const shoulder =
      0.099 * Math.sin(a + split) +
      0.034 * Math.sin(4 * a + seam) -
      0.205 * cleft -
      0.071 * fissure
    const shelf = 0.66 + 0.56 * (0.5 + 0.5 * Math.sin(3 * a + seam))
    let previous = -Infinity,
      drop = 0
    for (let ring = 0; ring < count; ring++) {
      const j = sectors === 48 ? rows[ring] : ring
      const [t, side, tone, setback] = layers[j]
      const chips = hash(seed + k, j, 564) - 0.5
      const rim = j < 3 ? 0 : Math.min(1, (j - 2) * 0.5, (27 - j) * 0.5)
      const reach =
        scale *
        (side + setback * shelf + rim * 0.015 * chips) *
        (1 - loss * t * t)
      const u = along * reach + lean * t,
        v = across * reach
      // Slabs thin out along a joint. Relax the crown towards the
      // shared centre so a split does not cut through the cap.
      const bed =
        t + (slopeY - 1) * t * (1 - t) * 2 - 0.55 * loss * t * t * (1 - t) * 3
      const crest = shoulder * t * t * Math.min(1, side / cap)
      const tilt = slope * u + 0.085 * v
      const sample =
        j === 0
          ? -Math.max(1.21 * radius, h)
          : j === 1
            ? h * (-0.21 + tilt * 0.27)
            : h * (bed + tilt * (0.47 + 0.53 * t) + crest)
      // Extend the windward toe down a steep slip face. Take this
      // meridian's contact sample just once and reuse it for shading.
      if (j === 2 && bank) {
        if (i === k) bank.feet[k] = bank.height(radius * u, radius * v)
        const foot = bank.feet[k]
        drop = Math.min(0, foot + radius * 0.079 - sample)
        const base = Math.min(previous, foot - radius * 0.15)
        previous = Math.max(position.getY(i) + height * 0.003, base)
        position.setY(columns + i, previous)
      }
      // A steeply dipping bed can otherwise turn through the previous
      // lip where the rock steps in. Beyond the shoulder the rings turn
      // inwards to form a roof, so they follow the dip again.
      const y =
        j <= 22
          ? Math.max(
              sample + drop * Math.max(0, 1 - 2.5 * t),
              previous + height * 0.003,
            )
          : sample
      previous = y
      const id = ring * columns + i
      position.setXYZ(id, radius * u, y, radius * v)
      const varnish =
        stain * (0.4 + 0.6 * clamp(streak * 3 + 0.36 + chips * 0.17))
      const value = tone * (1.16 - 0.95 * streak + 0.059 * chips)
      color.setXYZ(
        id,
        clamp(stone.r * value * (1 + 0.18 * varnish)),
        clamp(stone.g * value * (1 - 0.024 * varnish)),
        clamp(stone.b * value * (1 - 0.13 * varnish)),
      )
    }
  }
  const end = position.count - 1
  position.setXYZ(end, lean * radius, h * (1.009 + slope * lean), 0)
  color.setXYZ(end, clamp(stone.r * 1.23), clamp(stone.g * 1.15), stone.b)
}
