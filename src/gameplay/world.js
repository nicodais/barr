// World coordinates are metres. Keep the existing coordinate frame for all
// saved landmarks, gates, replays and tyre cells. Rendering and Rapier share
// the same world query, including when sampling a tile before it is visible.
export const tileSize = 128
export const desertEdge = 1800
export const originalEdge = 900
const fadeDistance = 140
const returnDistance = 220

// The compact events retain their authored inward warp. On an expanded map
// return to the same side, clamping both axes near a corner. A radial warp
// there would discard almost a kilometre of travel.
export function returnPoint({ x, z }, field) {
  const yaw = Math.atan2(-x, -z)
  if (!field) {
    const length = Math.hypot(x, z) || 1
    const r = originalEdge - returnDistance
    return { x: (x / length) * r, z: (z / length) * r, yaw }
  }
  const r = desertEdge - returnDistance
  return {
    x: Math.max(-r, Math.min(r, x)),
    z: Math.max(-r, Math.min(r, z)),
    yaw,
  }
}

export function updateBoundary(state, x, z, dt, field) {
  if (state.returning) {
    state.fade = Math.max(0, state.fade - dt / 0.9)
    if (!state.fade) state.returning = false
    return false
  }
  const edge = field ? desertEdge : originalEdge
  const d = Math.max(Math.abs(x), Math.abs(z))
  const t = Math.min(1, Math.max(0, (d - (edge - fadeDistance)) / fadeDistance))
  state.fade = t * t * (3 - 2 * t)
  state.returning = d >= edge
  return state.returning
}

// Each row is a crest centre, bearing along the crest in degrees, summit
// elevation, half length and signed sweep of the horns. A staggered second
// line in each sector gives a choice of a high traverse or a lower saddle.
// No new textures, terrain meshes, shadow passes or permanent colliders.
const crests = {
  liwa: [
    [214, 1340, 11, 109, 394, 63],
    [-1090, 1256, -31, 88, 322, 45],
    [-1350, -244, 97, 116, 403, 57],
    [-1110, -1288, 23, 94, 359, -46],
    [168, -1320, 167, 101, 390, 53],
    [1260, -1120, 44, 97, 344, 43],
    [1360, 46, -75, 106, 352, 48],
    [1138, 1328, -28, 88, 315, -38],
  ],
  badayer: [
    [-374, 1230, 153, 91, 294, -48],
    [-1260, 1198, 51, 83, 309, 56],
    [-1320, 240, 72, 93, 363, -67],
    [-1258, -1200, 123, 88, 329, 53],
    [-168, -1270, -17, 86, 283, -44],
    [1060, -1244, 41, 92, 326, -47],
    [1296, -190, 115, 89, 343, 64],
    [1180, 1236, 152, 84, 304, 55],
  ],
  lahbab: [
    [270, 1230, 163, 97, 316, 51],
    [-1106, 1316, 24, 86, 286, -44],
    [-1270, -70, -76, 99, 345, 46],
    [-1300, -1160, 49, 94, 343, -48],
    [-322, -1372, -9, 103, 374, 52],
    [1226, -1280, 146, 92, 311, -37],
    [1328, 312, 63, 94, 348, -52],
    [1144, 1322, 17, 82, 279, 38],
  ],
  fossilrock: [
    [-116, 1292, -24, 85, 365, -28],
    [-1290, 1110, 42, 73, 261, -21],
    [-1352, -362, 80, 89, 367, 31],
    [-1064, -1288, 138, 77, 281, 28],
    [266, -1210, -6, 79, 287, 22],
    [1222, -1100, 57, 81, 320, 25],
    [1298, 8, -57, 90, 344, -24],
    [1254, 1270, 132, 79, 316, 33],
  ],
}

// Index only intersected 128 m tiles. No area-sized arrays or per-sample
// allocations. Tile contents do not depend on the order of travel.
const tileKey = (i, j) => i * 65536 + j
const fields = new Map()
const crownSpan = Math.sqrt(1.01) - 0.1
function add(bins, x, z, angle, height, length, bend) {
  const c = Math.cos(angle),
    s = Math.sin(angle)
  // Bound the combined fall along a horn and down the slip face.
  length = Math.max(length, (height + 19) / 0.35)
  bend = Math.max(-0.12 * length, Math.min(0.12 * length, bend))
  const ridge = { x, z, c, s, height, length, bend }
  const across = Math.abs(bend) + (height + 15) / 0.39
  const dx = Math.abs(c) * length + Math.abs(s) * across
  const dz = Math.abs(s) * length + Math.abs(c) * across
  for (
    let i = Math.floor((x - dx) / tileSize);
    i <= Math.floor((x + dx) / tileSize);
    i++
  )
    for (
      let j = Math.floor((z - dz) / tileSize);
      j <= Math.floor((z + dz) / tileSize);
      j++
    ) {
      const key = tileKey(i, j)
      let list = bins.get(key)
      if (!list) bins.set(key, (list = []))
      list.push(ridge)
    }
}

export function desertField(region) {
  if (!Object.hasOwn(crests, region)) return null
  if (fields.has(region)) return fields.get(region)
  const bins = new Map()
  const peaks = crests[region].map(([x, z, degrees, h, l, b], index) => {
    const a = (degrees * Math.PI) / 180
    add(bins, x, z, a, h, l, b)
    const offset = index % 2 ? -0.42 : 0.42
    add(
      bins,
      x + Math.cos(a) * l * offset - Math.sin(a) * 176,
      z + Math.sin(a) * l * offset + Math.cos(a) * 176,
      a - offset * 0.45,
      h * 0.69,
      l * 0.76,
      -b * 0.52,
    )
    return { x, z }
  })
  function height(x, z, floor) {
    const distance = Math.max(Math.abs(x), Math.abs(z)) - originalEdge
    if (distance <= 0) return floor
    const list = bins.get(
      tileKey(Math.floor(x / tileSize), Math.floor(z / tileSize)),
    )
    if (!list) return floor
    // Ease the shoulders into the original ground. Limit the grade of the
    // approach instead of multiplying the elevation by a sharp fade.
    const apron = distance * 0.5 - 10
    let top = floor
    for (const r of list) {
      const dx = x - r.x,
        dz = z - r.z
      const u = (dx * r.c + dz * r.s) / r.length
      if (Math.abs(u) >= 1) continue
      // Rounded windward ramp, sharper lee and a curved, tapered lip.
      // Keep a finite slope along the crest by using a rounded absolute value.
      const v = dz * r.c - dx * r.s - r.bend * u * u
      const crown =
        r.height -
        ((r.height + 19) * (Math.sqrt(u * u + 0.01) - 0.1)) / crownSpan
      const rim = Math.max(0, 9 - Math.abs(v * 0.93))
      const raw = crown - (v < 0 ? -v * 0.39 : v * 0.54) - (rim * rim) / 36
      const roll = Math.max(0, 12 - Math.abs(raw - apron))
      const y = Math.min(raw, apron) - (roll * roll) / 48
      if (y <= top - 8) continue
      const toe = Math.max(0, 8 - Math.abs(y - top))
      top = Math.max(top, y) + (toe * toe) / 32
    }
    return top
  }
  const field = { height, peaks }
  fields.set(region, field)
  return field
}
