import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { duneRidge } from '../src/dune-ridges.js'
import { sculptedHills } from '../src/sculpted-hills.js'
import { carSample, medalLines } from '../src/medal-lines.js'
import { routes } from '../src/sprint.js'

for (const id of ['liwa', 'badayer', 'fossilrock'])
  assert.equal(duneRidge({ id }), null)

const dune = { x: 200, z: 260, bearing: (70 * Math.PI) / 180 }
const ridge = duneRidge({ id: 'lahbab', greatDune: dune })
const ca = Math.cos(dune.bearing),
  sa = Math.sin(dune.bearing)
const at = (s, q) =>
  ridge(dune.x + ca * s - sa * q, dune.z + sa * s + ca * q, 0)

// The flags sit on the curved summit. Climb from the west and drop off
// down the steeper lee side. The outlying horn rises beyond a low saddle.
assert.ok(at(0, 0) > 131 && at(0, 0) < 133)
assert.ok(at(0, 0) - at(0, -100) > 38)
assert.ok(at(0, 0) - at(0, 100) > 55)
assert.ok(at(144, 52) > at(90, 34) + 5)
assert.equal(ridge(200, 260), 1)
assert.equal(ridge(200, 260, 160), 160)
assert.equal(ridge(0, 0, 0), 0)

// Include both joins and the fast rejection bounds. Check the same 2 m
// spacing as the highest resolution visual and physical meshes.
let steepest = 0
for (let s = -490; s <= 520; s += 2) {
  for (let q = -380; q <= 366; q += 2) {
    const dx = at(s + 2, q) - at(s - 2, q)
    const dz = at(s, q + 2) - at(s, q - 2)
    steepest = Math.max(steepest, Math.hypot(dx, dz) / 4)
  }
}
assert.ok(steepest < Math.tan((37 * Math.PI) / 180))

// The staggered lips on either side of the opening run, the outside
// bank on the turn and the far peak all rise above the old terrain.
function launch(s, d, floor) {
  return ridge(
    -44 + 0.5 * s - Math.sqrt(0.75) * d,
    -424 - Math.sqrt(0.75) * s - 0.5 * d,
    floor,
  )
}
for (const [s, d, min] of [
  [-99, 90, 54],
  [102, 92, 51],
  [-128, 197, 34],
  [147, 258, 47],
  [78, 389, 60],
  [7, 501, 71],
]) {
  assert.ok(launch(s, d, 15) > min)
  assert.equal(launch(s, d, 90), 90)
  assert.equal(launch(s, d), 0)
}
// Include the ends of the interpolated strips and the broad-phase limits.
for (let x = -710; x < 70; x += 2)
  for (let z = -1030; z < -290; z += 2) assert.ok(ridge(x, z, 12) >= 12)

// Replays store world-space heights. Even the apron must leave every
// recorded line and the full width of every timed gate unchanged.
function outside(x, z) {
  assert.equal(ridge(x, z, 0), 0)
  assert.equal(ridge(x, z), 0)
}
const route = routes.lahbab
for (const { x, z, dx, dz, r, px, pz, d } of route.gates) {
  for (let j = -r; j <= r; j++) outside(x - dz * j, z + dx * j)
  // Include the width of the car and space for a slide between gates.
  for (let u = 0; u <= d; u += 2)
    for (let j = -r - 7; j <= r + 7; j += 2)
      outside(px + dx * u - dz * j, pz + dz * u + dx * j)
}
const raw = readFileSync('assets/field/race-lahbab.mesh')
const lines = medalLines(
  raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength),
  route,
)
assert.equal(lines.length, 3)
const car = carSample()
for (const line of lines) {
  for (let k = 0; k <= line.duration * 60; k++) {
    line.sample(k / 60, car)
    const { x, z } = car.position
    outside(x, z)
    for (const dx of [-4, 4]) for (const dz of [-4, 4]) outside(x + dx, z + dz)
  }
}

// Precomputing the stationary axes must preserve the exact falloff,
// including overlapping ellipses and forms wider than they are long.
const shapes = [
  { x: 9, z: -10, lengthR: 12, widthR: 23, angle: 0.541, height: 17 },
  { x: 5, z: -2, lengthR: 21, widthR: 7, angle: 2.13, height: 13 },
]
const rise = sculptedHills(shapes)
assert.equal(sculptedHills([])(4, 12), 0)
for (let x = -40; x <= 40; x++)
  for (let z = -40; z <= 40; z++) {
    let ref = 0
    for (const h of shapes) {
      const dx = x - h.x,
        dz = z - h.z,
        c = Math.cos(h.angle),
        s = Math.sin(h.angle)
      const a = (dx * c + dz * s) / h.lengthR
      const b = (-dx * s + dz * c) / h.widthR
      const r = Math.sqrt(a * a + b * b)
      if (r < 1) ref += h.height * (1 - r * r) * (1 - r * r)
    }
    assert.equal(rise(x, z), ref)
  }
