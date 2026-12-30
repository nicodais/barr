import assert from 'node:assert/strict'
import { Scene, Color, Mesh, Vector3, DirectionalLight } from 'three/webgpu'
import { lip, bowlCover, sunlight, style, hours } from '../src/experience.js'
import { readRecords } from '../src/records.js'

// Physics and visual terrain must share the same runout, with no lateral
// force along the launch line or discontinuity at a spline knot.
const h = (d, x = 235) => lip(x, d - 345, Math.max(28, 158 - d * 0.34))
for (let d = 0; d <= 300; d += 0.125) {
  assert(Number.isFinite(h(d)))
  assert(Math.abs(h(d, 235.95) - h(d, 234.05)) < 1e-6)
  assert(Math.abs(h(d + 0.01) - h(d - 0.01)) < 0.012)
  assert(Math.abs(h(d - 0.01) - 2 * h(d) + h(d + 0.01)) < 0.00003)
}
for (const [x, z] of [
  [235, -370],
  [69, -250],
  [0, 0],
  [235, 365],
  [600, 100],
]) {
  assert.equal(lip(x, z, 17), 17)
}
assert(h(55) > h(51) && h(64) < h(55))
assert(h(162) > h(159) && h(173) < h(162))
assert(h(555) > h(430) + 30)
assert(h(555) > h(665) + 30)
// The upper wall used to inherit the salt colour of the buried flat.
assert(bowlCover(235, 210) > 0.7)
for (let z = 55; z <= 366; z++) {
  for (let x = -96; x <= 578; x += 8) {
    const rise = lip(x, z, 12) - 12
    const tint = bowlCover(x, z)
    if (rise <= 1.5) assert.equal(tint, 0)
    if (rise >= 39) assert(tint > 0.7 && tint < 0.85)
    assert(Math.abs(tint - bowlCover(x, z + 0.1)) < 0.01)
  }
}

function lighting(stageId) {
  const rig = {
    scene: new Scene(),
    sun: new DirectionalLight(),
    renderer: {},
    ridges: { mesh: new Mesh() },
    fog: { near: 110, far: 560, color: new Color() },
    hemi: { color: new Color(), groundColor: new Color(), intensity: 1 },
    update() {},
  }
  const clock = {
    time: 0.213,
    evaluate() {
      this.changed = true
    },
  }
  const game = {
    tier: 'low',
    terrain: { sand: {}, surface: { time: 0 }, chunks: new Map(), pending: [] },
    rig,
    timeOfDay: clock,
    settings: { region: 'liwa' },
    lap: stageId === undefined ? undefined : { course: { stageId } },
  }
  sunlight(game)
  return game
}
for (const [preset, time] of Object.entries(hours)) {
  style.time = preset
  const regular = lighting()
  assert.equal(regular.timeOfDay.time, time)
  assert.equal(regular.timeOfDay.changed, true)
  const { rig } = regular
  const sun = new Vector3()
  rig.update(
    { azimuth: 5.18, elevation: 0.19, night: 0, haze: 0.1 },
    sun,
    new Vector3(),
    new Vector3(20, 60, 300),
  )
  assert(Math.abs(sun.length() - 1) < 0.00001)
  const sea = rig.scene.getObjectByName('Erg')
  assert(
    sea.geometry.attributes.color.array.every(
      (v) => Number.isFinite(v) && v > 0,
    ),
  )
  assert.equal(
    sea.geometry.attributes.color.count,
    sea.geometry.attributes.position.count,
  )
  assert.equal(sea.geometry.index.count % 3, 0)
}
assert.equal(lighting(-1).timeOfDay.time, hours.night)
style.time = 'dusk'
assert.equal(lighting(-1).timeOfDay.time, hours.dusk)
assert.equal(lighting(0).timeOfDay.time, 0.213)
assert.equal(lighting(11).timeOfDay.time, 0.213)
assert.deepEqual(readRecords('liwa'), { jump: 0, drift: 0, speed: 0 })
globalThis.localStorage = {
  getItem: () => '{"jump":69.5,"speed":-1,"drift":"NaN"}',
}
assert.deepEqual(readRecords('liwa'), { jump: 69.5, drift: 0, speed: 0 })
delete globalThis.localStorage
console.log(
  'Verified the launch profile, bowl, sky and time presets, tour lighting and record loading.',
)

import { skyline } from '../src/daylight.js'
// A north-south ridge must shade the correct side at each end of the day.
const n = 96,
  hills = new Float32Array(n * n),
  shade = new Uint8Array(n * n)
for (let z = 0; z < n; z++) hills[48 + n * z] = 7
for (const direction of [-1, 1]) {
  skyline(hills, shade, new Vector3(direction, 0.22, 0).normalize(), n, 1)
  assert(shade[48 * n + 48 - direction * 11] > 240)
  assert.equal(shade[48 * n + 48 + direction * 11], 0)
}
skyline(hills, shade, new Vector3(0, 1, 0), n, 1)
assert(!shade.some(Boolean))
console.log('Verified sunrise, sunset and overhead terrain shadows.')
