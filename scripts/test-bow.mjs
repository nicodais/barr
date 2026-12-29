import assert from 'node:assert/strict'
import { elevation, encodeHeight } from '../src/bow.js'
import { treadLayer } from '../src/treads.js'
for (let tick = -117; tick <= 205; tick++) {
  const h = tick * 0.001
  assert.ok(Math.abs(elevation[encodeHeight(h)] - h) < 0.0015)
}
for (const mobile of [true, false]) {
  const t = treadLayer({}, mobile)
  const m = t.map.image.data,
    n = t.map.image.width
  t.center(0, 0, 0)
  const w = Array.from({ length: 4 }, () => ({
    contact: true,
    contactX: 0,
    contactZ: 0,
    steer: 0,
    spin: 1,
  }))
  const p = Array.from({ length: 4 }, () => ({
    press: 1.2,
    bank: 1,
    side: -5,
    cut: 0.1,
    shear: -0.9,
  }))
  const g = {
    forward: { x: 0, z: 1 },
    vehicle: { soil: { wheels: p } },
    visualContacts: w,
    settings: { vehicle: { body: 'wagon' } },
  }
  const read = (s, z) => {
    const x = (Math.floor((s * n) / 20) + n) % n,
      y = (Math.floor((z * n) / 20) + n) % n
    return elevation[m[4 * (y * n + x)]]
  }
  const clear = m.slice()
  t.dress(g)
  assert.ok(read(-0.25, 0) > 0.12 && read(0.25, 0) === 0)
  assert.ok(t.heightAt(-0.25, 0, 0) > 0.094)
  assert.equal(t.heightAt(-0.25 + 20, 0, 0), 0)
  assert.equal(t.heightAt(0.25, 0, -0.065), -0.065)
  for (const c of p) c.shear = 1
  t.dress(g)
  assert.ok(read(0.25, 0) > 0.12 && read(-0.25, 0) === 0)
  for (const c of p)
    Object.assign(c, { brakeSlip: 1, forward: 15, bank: 0, side: 0, ridge: 0 })
  t.dress(g)
  assert.ok(read(0, 0.25) > 0.075 && read(0, -0.25) === 0)
  for (const c of p) c.forward = -15
  t.dress(g)
  assert.ok(read(0, -0.25) > 0.075 && read(0, 0.25) === 0)
  for (const r of w) r.contact = false
  t.dress(g)
  assert.deepEqual(m, clear)
  for (const r of w) r.contact = true
  t.dress(g)
  t.center(-0.6, 0.6, 0.02)
  assert.deepEqual(m, clear)
  t.dress(g)
  t.reset()
  t.dress({ ...g, choosing: true })
  assert.deepEqual(m, clear)
}
console.log(
  'Wheel-side piles swap sides, follow pressure, clear on jump and restore wrapped pixels',
)

// Both grids wrap in the world. Compare the signed slopes at each texel
// against a direct finite difference, including the wrap on both axes and
// the nonlinear compression above 74 mm of displaced sand.
for (const mobile of [true, false]) {
  const t = treadLayer({}, mobile)
  const { data, width: n } = t.map.image
  const slope = (a, b) =>
    128 +
    Math.round(
      Math.max(
        -127,
        Math.min(127, (elevation[a] - elevation[b]) * ((n / 20) * 63.5)),
      ),
    )
  const at = (x, z) => data[4 * (((z + n) % n) * n + ((x + n) % n))]
  t.center(0, 0, 0)
  for (let i = 0; i < 66; i++) {
    const a = i * 2.31
    t.sweep(
      {
        x: Math.cos(a) * i * 0.07,
        z: Math.sin(a) * i * 0.06,
        ux: Math.cos(a),
        uz: Math.sin(a),
        travel: 0.34 + Math.abs(Math.sin(i)) * 0.8,
        half: 0.22,
        depth: 0.108,
        slip: 0.79,
        roll: 1.25,
        slide: i % 2 ? -1 : 1,
        bank: 0.97,
        phase: a,
        soft: 0.25,
        body: 'wagon',
        bike: false,
      },
      i / 30,
    )
  }
  t.finish()
  function checkSlopes() {
    let high = 0,
      low = 0,
      edge = 0
    for (let z = 0; z < n; z++)
      for (let x = 0; x < n; x++) {
        const k = 4 * (z * n + x)
        if (elevation[data[k]] > 0.074) high++
        if (elevation[data[k]] < -0.058) low++
        if ((x === 0 || z === 0) && data[k] !== 128) edge++
        assert.equal(data[k + 2], slope(at(x - 1, z), at(x + 1, z)))
        assert.equal(data[k + 3], slope(at(x, z - 1), at(x, z + 1)))
      }
    assert.ok(high > 30 && low > 30 && edge > 30)
  }
  checkSlopes()
  const rest = data.slice()
  // Four overlapping ploughs displace a bed which already contains deep
  // cuts and ridges. Releasing in the wrong order loses the older slopes.
  const g = {
    settings: { vehicle: { body: 'wagon' } },
    forward: { x: 0.6, z: 0.8 },
    visualContacts: Array.from({ length: 4 }, (_, i) => ({
      contact: true,
      contactX: i * 0.08 - 0.21,
      contactZ: 0.14 - i * 0.09,
      steer: i * 0.11,
      spin: i * 0.6,
    })),
    vehicle: {
      soil: {
        wheels: Array.from({ length: 4 }, (_, i) => ({
          press: 0.7 + i * 0.18,
          cut: 0.094,
          side: 4,
          bank: 0.95,
          shear: i & 1 ? 1 : -1,
          brakeSlip: i * 0.28,
          forward: 13,
        })),
      },
    },
  }
  t.dress(g)
  assert.ok(data.some((v, i) => i % 4 === 0 && v !== rest[i]))
  checkSlopes()
  g.choosing = true
  t.dress(g)
  assert.deepEqual(data, rest)
}
console.log(
  'Checked 1,458,176 wrapped normal components under fine treads and overlapping ploughs',
)
