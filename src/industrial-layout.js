import { local } from './expedition-art-mesh.js'

// All dimensions are metres. Use the game's original survey points for
// discovery, artwork and contacts. Reverse the original power tower yaw
// to put the crossarms perpendicular to the conductor spans.
export const industrial = (id) => id === 'oilwell' || id === 'pylons'
export const corners = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
]
const valveYaw = [0.9, 2.4, 5.1]
export const circuits = [
  [3.42, 10.8],
  [3.96, 13.33],
  [3.04, 15.86],
]
const sag = 1.13
export const droop = (t) => 4 * sag * t * (1 - t)

// Per-pier range includes all four corners so no downhill face floats.
function footing(f, x, z, w, d = w) {
  let lo = Infinity,
    hi = -Infinity
  for (const a of [-1, 0, 1])
    for (const b of [-1, 0, 1]) {
      const y = f.ground(x + w * a, z + d * b)
      lo = Math.min(lo, y)
      hi = Math.max(hi, y)
    }
  return { x, z, bottom: lo - 0.36, top: hi + 0.21 }
}

function hull(rings) {
  const pts = []
  for (const [height, r] of rings)
    for (const [x, z] of corners) pts.push(x * r, height, z * r)
  return new Float32Array(pts)
}

export function planIndustrial(loc, floor, shapes) {
  const line = loc.id === 'pylons'
  const parts = shapes.map((shape, i) => {
    const x = loc.x + shape.x,
      z = loc.z + shape.z
    const rotY = line ? -shape.rotY : (shape.rotY ?? valveYaw[i - 3])
    const f = local({ x, z, yaw: rotY }, floor)
    const p = { ...shape, rotY, f, base: floor(x, z) }
    if (line) {
      p.feet = corners.map(([a, b]) => footing(f, a * 1.36, b * 1.36, 0.35))
      p.rise = Math.max(...p.feet.map((p) => p.top))
      return p
    }
    const pad = (p.pad = footing(f, 0, 0, shape.hx ?? 0.76, shape.hz ?? 0.76))
    if (i === 0) {
      p.hull = hull([
        [pad.bottom, 2.4],
        [pad.top + 3.25, 2.4],
        [pad.top + 17.55, 0.6],
      ])
      p.y = 0
    } else {
      const high = pad.top + (i === 1 ? 2.17 : i === 2 ? 1.046 : 1.595)
      p.hy = (high - pad.bottom) * 0.5
      p.y = (high + pad.bottom) * 0.5
    }
    return p
  })
  if (!line) return parts
  // The centreline can cross a ridge between two depressions. Survey
  // both lower phases, including the insulator drop and sag.
  for (let i = 1; i < parts.length; i++) {
    const a = parts[i - 1],
      b = parts[i]
    const length = Math.hypot(a.x - b.x, a.z - b.z)
    let lift = 0
    for (const sign of [-1, 1])
      for (let j = 0; j <= 34; j++) {
        const t = j / 34
        const wire =
          a.rise +
          (b.base + b.rise - a.base - a.rise) * t +
          circuits[0][1] -
          1 -
          droop(t)
        const surface = a.f.ground(sign * circuits[0][0], length * t)
        lift = Math.max(lift, surface + 6.35 - wire)
      }
    a.rise += lift
    b.rise += lift
  }
  for (const p of parts) {
    p.y = 0
    p.hull = hull([
      [Math.min(...p.feet.map((f) => f.bottom)), 1.56],
      [p.rise, 1.56],
      [p.rise + 16.34, 0.4],
    ])
  }
  return parts
}
