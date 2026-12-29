import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import { History, pose } from '../src/recorder.js'
import { cameraRig } from '../src/replay-stage.js'
import { replaySand } from '../src/replay-sand.js'

const wheels = Array.from({ length: 4 }, (_, j) => ({
  x: j % 2 ? 0.93 : -0.93,
  y: -0.52,
  z: j < 2 ? 1.45 : -1.45,
  steer: 0.14,
  spin: 1.1,
  contact: true,
  contactX: j % 2 ? 0.93 : -0.93,
  contactY: 0,
  contactZ: 0,
  normalX: 0,
  normalY: 1,
  normalZ: 0,
}))
const view = { root: new T.Group() }
view.root.add(new T.Group())
const g = {
  view,
  settings: { region: 'liwa', vehicle: { body: 'wagon' } },
  vehicle: {
    wheels,
    telemetry: {
      speed: 22,
      speedKph: 79.2,
      wheelsOnGround: 4,
      slipAngle: -0.3,
      rolling: false,
    },
  },
  input: { vehicle: { throttle: 0.9 } },
  renderPos: new T.Vector3(0, 1, 0),
  renderQuat: new T.Quaternion(),
  visualContacts: wheels,
  rig: { scene: new T.Scene() },
  terrain: { chunks: new Map() },
  chase: { reducedMotion: false },
  timeOfDay: { state: { night: 0 } },
  airborneColor: new T.Color('#c79158'),
  sunDir: new T.Vector3(0.6, 0.44, 0.67),
  groundAt: () => 0,
}
g.vehicle.soil = {
  wheels: wheels.map((_, i) => ({
    press: 1.2 + i * 0.2,
    shear: 0.58,
    bank: 0.31,
  })),
}
g.sandFilm = new T.Vector4(0.37, 0.42, 0.53, 0.64)
g.psi = 17
const history = new History(),
  frame = pose(),
  pool = history.frames
const c = new T.PerspectiveCamera(68, 16 / 9, 0.3, 2400)
const set = cameraRig(g, history, frame)
const sand = replaySand(g, history)
for (const hz of [25, 30, 60, 72, 120]) {
  history.clear()
  for (let i = 0; i < hz * 40; i++) {
    g.renderPos.z = (22 * i) / hz
    g.renderQuat.setFromAxisAngle(
      new T.Vector3(0, 1, 0),
      Math.sin(i / hz) * 0.48,
    )
    for (const w of wheels) {
      w.contactZ = g.renderPos.z + w.z
      w.spin = i * 0.14
      w.contact = i % 20 !== 3
    }
    history.add(g, 1 / hz)
  }
  assert.equal(pool, history.frames)
  assert(history.count <= pool.length)
  assert(history.duration > 7.8 && history.duration <= 8.01)
  sand.build(false)
  const samples = []
  for (let i = 0; i < 21; i++) {
    const t = history.from + (history.duration * i) / 20
    history.sample(t, frame)
    samples.push(frame.position.z)
    assert.equal(frame.psi, 17)
    assert.equal(frame.wheels[2].press, 1.6)
    assert.equal(frame.wheels[1].bank, 0.31)
    assert.equal(frame.wheels[3].shear, 0.58)
    assert.equal(frame.wheels[1].residue, 0.42)
    assert(Math.abs(frame.position.z - 22 * (t - 1 / hz)) < 0.01)
    assert(Math.abs(frame.rotation.length() - 1) < 1e-5)
    for (let j = 0; j < 4; j++) {
      set(c, j)
      assert.ok(c.position.distanceTo(frame.position) > 0.4)
      assert.ok(c.matrixWorld.elements.every(Number.isFinite))
      sand.render(t, c, false)
    }
  }
  for (let i = 20; i >= 0; i--) {
    history.sample(history.from + (history.duration * i) / 20, frame)
    assert.equal(frame.position.z, samples[i])
  }
  for (const mesh of g.rig.scene.children[0].children) {
    assert(mesh.geometry.drawRange.count <= mesh.geometry.index.count)
    for (const attr of Object.values(mesh.geometry.attributes))
      assert.ok(attr.array.every(Number.isFinite))
  }
  history.add(g, 0.05)
  g.renderPos.z += 40
  history.add(g, 0.05)
  assert.equal(history.count, 1)
}
sand.hide()
assert.ok(!g.rig.scene.children[0].visible)
console.log(
  'Replay · 25–120 Hz, wrap, bidirectional seek, four cameras, dust buffers & warps',
)

history.clear()
const cup = {
  time: 59.99,
  score: 690,
  tilt: 0.5,
  wave: 0,
  tea: 0.1,
  splash: 0,
  percent: 10,
  status: 'running',
}
g.karak = { run: cup }
history.add(g, 1 / 120)
Object.assign(cup, {
  status: 'timeout',
  time: 60,
  score: 712,
  percent: 8,
  tea: 0.08,
  tilt: -0.5,
})
history.add(g, 1 / 120)
history.sample((history.from + history.to) * 0.5, frame)
assert(Math.abs(frame.cup.tilt) < 0.001)
history.sample(history.to, frame)
assert.equal(frame.cup.score, 712)
assert.equal(frame.cup.percent, 8)
assert.equal(frame.cup.time, 60)
g.karak = null
history.clear()
g.sprint = { run: { index: 9, clock: 42 } }
history.add(g, 1 / 60)
Object.assign(g.sprint.run, { index: 10, clock: 42.01, done: true })
history.add(g, 1 / 120)
history.sample(history.to, frame)
assert(!frame.cup)
assert.equal(frame.sprint.index, 10)
assert.equal(frame.sprint.time, 42.01)

// Replay HUD and exported cards follow the event that was recorded.
// A rolling lap has already reset its live gate and elapsed time.
delete g.sprint
g.finish = { element: { hidden: false } }
for (const [kind, state, count, index, t] of [
  [
    'lap',
    { course: { gates: 16 }, last: 72.51, elapsed: 0.02, gate: 0 },
    16,
    16,
    72.51,
  ],
  [
    'expedition',
    { run: { course: { gates: Array(7) }, index: 7, result: 48.11 } },
    7,
    7,
    48.11,
  ],
  [
    'challenge',
    { run: { kind: 'roam', found: 47, index: 5, result: 44, spots: Array(6) } },
    6,
    5,
    44,
  ],
  ['challenge', { run: { kind: 'bash', result: 5431, left: 0 } }, 0, 0, 0],
]) {
  g[kind] = state
  history.clear()
  history.add(g, 1 / 60)
  history.add(g, 1 / 120)
  history.sample(history.to, frame)
  assert.equal(frame.sprint.index, index)
  assert.equal(frame.sprint.total, count)
  assert.equal(frame.sprint.time, t)
  assert.equal(frame.sprint.found, state.run?.found ?? null)
  assert.equal(frame.sprint.points, state.run?.kind === 'bash' ? 5431 : null)
  delete g[kind]
}
delete g.finish
