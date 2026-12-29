import assert from 'node:assert/strict'
import { bedPhysics } from '../src/transport.js'
import { localTracks } from '../src/stream.js'
import { contactPatches, treadLayer, patchGrid } from '../src/treads.js'

function model(mobile = true) {
  const uniforms = {
    uContactSize: { value: 193 },
    uHeading: { value: { x: 0, y: 1 } },
  }
  const bed = {
    uniforms,
    cx: 0,
    cz: 0,
    time: 0,
    changed: new Set(),
    texture: {},
    pixels: new Uint8Array(193 ** 2 * 4),
    clear() {
      this.marks.clear()
      this.changed.clear()
    },
  }
  const g = {
    settings: { vehicle: { body: 'wagon' } },
    vehicle: { telemetry: { landingImpact: 0 } },
  }
  localTracks(bed)
  const settle = bedPhysics(bed)
  const detail = treadLayer(uniforms, mobile)
  const step = contactPatches(g, bed, detail)
  const layer = detail.map.image
  function read(x, z) {
    const n = layer.width
    const index = (s) => ((Math.floor((s * n) / 20) % n) + n) % n
    const i = (index(z) * n + index(x)) * 4
    return [...layer.data.slice(i, i + 4)]
  }
  function sample(x, z) {
    const i = Math.round(x * 4),
      j = Math.round(z * 4)
    return bed.marks.get((32768 + i) * 65536 + 32768 + j)
  }
  function drive(
    steps,
    {
      psi = 22,
      dt = 1 / 30,
      speed = 12,
      slip = 0,
      x = 0,
      z = 0,
      steer = 0,
      body = 'wagon',
      mask = 15,
      soft = 0.6,
      bike = false,
      solid = 0,
      compression = 0.28,
    } = {},
  ) {
    g.psi = psi
    g.settings.vehicle.body = body
    const wheels = Array.from({ length: 4 }, (_, i) => ({
      contactX: x + (i % 2 ? 1 : -1) * 0.75,
      contactZ: z + (i < 2 ? 1.5 : -1.5),
      contact: !!(mask & (1 << i)),
      steer: i < 2 ? steer : 0,
      surfaceSoftness: soft,
      compression,
    }))
    for (let k = 0; k < steps; k++) {
      const u = k * speed * dt * Math.sin(slip),
        v = k * speed * dt * Math.cos(slip)
      for (const [i, w] of wheels.entries()) {
        w.contactX = x + (i % 2 ? 1 : -1) * 0.75 + u
        w.contactZ = z + (i < 2 ? 1.5 : -1.5) + v
      }
      settle(dt)
      bed.time += dt
      step(dt, x + u, z + v, wheels, speed, 0.3, bike, 0, slip, () => solid)
      bed.changed.clear()
    }
  }
  return { bed, drive, sample, detail, read, settle }
}
for (const mobile of [false, true]) {
  const track = model(mobile)
  const { bed, detail, read, drive, sample } = track
  drive(15, { mask: 3 })
  assert.ok(sample(0.75, 3)?.depth < 0)
  assert.ok(sample(-0.75, 3)?.depth < 0)
  assert.equal(sample(0.75, -1), undefined)
  assert.ok(read(0.75, 3)[0] < 128 && read(0.75, 3)[1] > 0)
  assert.ok(read(0.75, 3)[3] !== 128 || read(0.75, 3)[2] !== 128)
  const depths = Array.from(
    { length: 64 },
    (_, i) => read(0.75, 2 + i * 0.06)[0],
  )
  assert.ok(Math.max(...depths) - Math.min(...depths) > 6)
  const before = read(0.75, 3)
  detail.center(5, 6, bed.time)
  assert.deepEqual(read(0.75, 3), before)
  detail.center(17, 24, bed.time)
  assert.deepEqual(read(20.75, 23), [128, 0, 128, 128])
  detail.center(1, -2, bed.time)
  assert.deepEqual(read(0.75, 3), [128, 0, 128, 128])
  drive(1, { x: 15, mask: 3 })
  assert.equal(sample(5, 2), undefined)
  bed.clear()
  assert.equal(bed.marks.size, 0)
  drive(6, { mask: 0 })
  assert.equal(bed.marks.size, 0)
  drive(5, { solid: 0.8 })
  assert.equal(bed.marks.size, 0)
  drive(12, { bike: true })
  assert.ok(sample(0, 1)?.depth < 0)
  assert.equal(sample(0.75, 1), undefined)
  assert.equal(detail.map.image.data.byteLength, mobile ? 409600 : 1048576)
}
const straight = ({ hz = 30, ...m }) => {
  const t = model()
  t.drive(hz + 1, { dt: 1 / hz, ...m })
  return t
}
const deep = straight({ soft: 0.87 })
assert.ok(
  deep.sample(0.75, 4).depth < straight({ soft: 0.03 }).sample(0.75, 4).depth,
)
assert.ok(
  deep.sample(0.75, 4).depth <
    straight({ soft: 0.87, compression: 0.02 }).sample(0.75, 4).depth,
)
const crisp = straight({ steer: 0, mask: 1 })
const slide = straight({ steer: 0.43, mask: 1 })
assert.ok(slide.sample(-1.25, 7).depth > slide.sample(-0.25, 7).depth)
assert.ok(slide.sample(-1.25, 7).depth > (crisp.sample(-1.25, 7)?.depth ?? 0))
for (const hz of [20, 60, 120]) {
  const other = straight({ hz, soft: 0.87 })
  assert.ok(
    Math.abs(deep.sample(0.75, 4).depth - other.sample(0.75, 4).depth) < 0.009,
  )
  assert.ok(Math.abs(deep.read(0.75, 6)[0] - other.read(0.75, 6)[0]) < 4)
}
console.log(
  'Verified front and rear grooves, angled drift banks, suspension load, bike alignment, relocation, hard ground and texture wrap.',
)

{
  const low = straight({ psi: 15, soft: 0.68 }),
    high = straight({ psi: 35, soft: 0.68 })
  assert.ok(low.sample(0.75, 4).depth > high.sample(0.75, 4).depth)
  const area = (track) =>
    [...track.bed.marks.values()].filter((p) => p.depth < 0).length
  assert.ok(area(low) > area(high))
  const { bed, settle, sample } = low
  const t = bed.time
  const rut = sample(0.75, 4).depth
  bed.deposit(0.75, 4, 1, 0, 0.024)
  assert.equal(sample(0.75, 4).depth, rut)
  bed.deposit(3.5, 2, 1, 0, 0.019)
  bed.time = t + 0.12
  settle(0.12)
  const mound = sample(3.5, 2).depth
  assert.ok(mound > 0.015 && mound < 0.021)
  bed.time = t + 1
  settle(0.88)
  assert.ok(sample(3.5, 2).depth < mound)
  bed.deposit(600, 500, 1, 0, 0.01)
  assert.equal(sample(600, 500), undefined)
}

// Vertex positions stay on the same grid as the physics samples when
// recentring up or down a dune. Every full-size triangle has its corners.
assert.equal(patchGrid.length, 193)
for (let i = 0; i <= 24; i++) assert(patchGrid.includes(i))
for (let i = 0; i < 192; i++) {
  assert.equal(patchGrid[i] + patchGrid[192 - i], 24)
  const step = 2 * (patchGrid[i + 1] - patchGrid[i])
  assert([0.125, 0.25, 0.5].includes(step))
}
import { disturb } from '../src/disturb.js'
import { Matrix4 } from 'three/webgpu'
{
  const id = 32768 * 65536 + 32768
  const bed = {
    time: 1.2,
    marks: new Map([
      [id, { depth: -0.066, packed: 0.84, dx: 0, dz: 1, time: 1 }],
    ]),
  }
  const g = { terrain: { surface: bed }, renderPos: { x: 0, z: 0 } }
  const m = new Matrix4().makeScale(0.25, 0.25, 0.25)
  const leaf = m.clone(),
    stone = m.clone(),
    shadow = m.clone()
  assert.ok(disturb(g, leaf.elements, 0, true))
  assert(leaf.elements[5] < 0.11 && leaf.elements[6] > 0.1)
  assert.ok(disturb(g, stone.elements, 0, false, shadow.elements))
  assert(stone.elements[13] > 0.03 && shadow.elements[13] === 0)
  assert.equal(stone.elements[12], shadow.elements[12])
  const later = m.clone()
  bed.time = 2
  disturb(g, later.elements, 0, false)
  assert.equal(later.elements[13], 0)
  assert.notEqual(later.elements[12], 0)
  assert(!disturb(g, new Matrix4().elements, 0, false))
  g.highlights = { state: { bedTime: 0.5 } }
  assert(!disturb(g, m.elements, 0, true))
}

// Measure longitudinal variation along a wheel path. A tyre at high slip
// should leave a smeared rut, rather than a line of equally sharp blocks.
for (const mobile of [true, false]) {
  const marks = (body, steer = 0) => {
    const t = model(mobile)
    t.drive(30, { body, steer, mask: 1 })
    return Array.from(
      { length: 140 },
      (_, i) => t.read(-0.67, 4 + 0.048 * i)[1],
    )
  }
  const variation = (data) => Math.max(...data) - Math.min(...data)
  const wagon = marks('wagon')
  const smear = marks('wagon', 0.48)
  const truck = marks('pickup')
  const buggy = marks('buggy')
  assert.ok(variation(wagon) > 115)
  assert.ok(variation(smear) < variation(wagon) * 0.36)
  assert.notDeepEqual(wagon, truck)
  assert.notDeepEqual(truck, buggy)
}
console.log(
  'Verified distinct rolling prints and reduced tread detail during a slide.',
)
