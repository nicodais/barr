import assert from 'node:assert/strict'
import { Vector3, Vector4, DataTexture } from 'three/webgpu'
import { treadLayer } from '../src/treads.js'
import { cutLog } from '../src/cut-log.js'
import { replayCuts } from '../src/replay-cuts.js'
import { glsl } from '../src/glsl.js'
import { cutLight } from '../src/cut-light.js'

const fragment = glsl(cutLight, ['slope'], [], ['h', 'y'])
assert.match(fragment, /vec4 h=/)
assert.match(fragment, /vec4 y=/)
assert.match(fragment, /vec3 slope=/)
for (const mobile of [true, false]) {
  const u = {
    uPatchArea: { value: new Vector4(960, 0, 24, 1) },
    uContactMap: {
      value: new DataTexture(new Uint8Array(193 * 193 * 4).fill(179), 193, 193),
    },
  }
  const log = cutLog()
  const bed = {
    cx: 960,
    cz: 0,
    mesh: { visible: true },
    cutLog: log,
    recenter(x, z) {
      this.cx = x
      this.cz = z
      u.uPatchArea.value.set(x, z, 24, 1)
    },
  }
  const settings = { vehicle: { body: 'wagon' } }
  const g = { settings, terrain: { surface: bed, sand: u } }
  const live = treadLayer(u, mobile)
  const fine = live.map.image.data,
    coarse = u.uContactMap.value.image.data
  const scratch = live.area.clone()
  const p = {
    x: 0,
    z: 0,
    ux: 1,
    uz: 0,
    travel: 0.5,
    half: 0.198,
    depth: 0.073,
    bike: false,
    body: 'wagon',
    phase: 0,
    soft: 0.61,
    bank: 0.39,
    slip: 0.25,
    slide: 0.5,
    roll: 0.89,
  }
  for (let step = 0; step < 1980; step++) {
    const x = 0.5 * step,
      t = step / 30
    log.begin(x, 0, t)
    live.center(x, 0, t)
    for (let i = 0; i < 4; i++) {
      p.x = x + (i < 2 ? 1.4 : -1.4)
      p.z = i % 2 ? 0.87 : -0.87
      p.phase = x % 20
      log.add(p)
      live.sweep(p, t)
    }
  }
  live.finish()
  scratch.copy(live.area)
  assert.equal(log.count, 288)
  assert.equal(log.frame(0).time, (1980 - log.count) / 30)
  assert.equal(log.frame(4).paths[1].z, 0.87)
  assert.equal(log.bound(5000), log.count)
  assert.equal(log.bound(0), 0)
  const keep = fine.slice()
  const sim = replayCuts(g)
  const frame = {
    position: new Vector3(),
    wheels: [{}, {}, {}, {}],
    rotation: { x: 0, y: 0, z: 0, w: 1 },
  }
  const at = (step) => {
    frame.bedTime = step / 30
    frame.position.x = 0.5 * step
    sim.draw(frame)
    assert(Math.abs(bed.cx - frame.position.x) <= 4)
    return live.map.image.data
  }
  sim.start(1740 / 30)
  assert(sim.active)
  assert.notEqual(u.uContactMap.value.image.data, coarse)
  assert.notEqual(live.map.image.data, fine)
  const midpoint = at(1816).slice()
  const end = at(1979).slice()
  assert(end.some((v, i) => i % 4 === 0 && v < 70))
  // Once the original 20 m have scrolled out, the two texture fields
  // must be identical, down to the phase of a single tread block.
  assert(keep.every((v, i) => end[i] === v))
  assert(!midpoint.every((v, i) => end[i] === v))
  assert(at(1816).every((v, i) => midpoint[i] === v))
  assert(at(1979).every((v, i) => end[i] === v))
  sim.close()
  assert(!sim.active)
  assert.equal(bed.cx, 960)
  assert.equal(live.map.image.data, fine)
  assert.equal(u.uContactMap.value.image.data, coarse)
  assert.deepEqual(live.area, scratch)
  assert(keep.every((v, i) => v === fine[i]))
  assert(coarse.every((v) => v === 179))
  log.clear()
  assert.equal(log.count, 0)
}
console.log(
  'Replayed tyre sweeps · 15,840 stamps, ring wrap, seek and live bytes restored',
)
