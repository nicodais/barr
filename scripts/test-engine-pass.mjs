import { enginePass, passingTone } from '../src/engine-pass.js'
import { Vector3, PerspectiveCamera } from 'three/webgpu'
import assert from 'node:assert/strict'
const near = passingTone(1, 24, 30, 0, 3, {})
const far = passingTone(1, 24, -30, 0, 39, {})
assert.ok(
  near.pitch > far.pitch &&
    near.gain > far.gain * 8 &&
    near.cutoff > far.cutoff,
)
for (let i = 0; i < 3; i++) {
  for (const speed of [0, 3, 33, 68])
    for (const delta of [-450, -15, 24, 480]) {
      const tone = passingTone(i, speed, delta, 0, 7, {})
      assert.ok(
        tone.gain >= 0 &&
          tone.gain < 0.15 &&
          tone.pitch >= 0.3 &&
          tone.pitch < 2.55,
      )
    }
}
let count = 0,
  stopped = 0
const pan = []
const cfg = () => ({
  setTargetAtTime(value) {
    assert.ok(Number.isFinite(value))
    this.value = value
  },
})
const node = () => ({
  connect(b) {
    return b
  },
  disconnect() {},
})
const ctx = {
  currentTime: 0,
  createBufferSource: () => ({
    ...node(),
    playbackRate: cfg(),
    start() {
      count++
    },
    stop() {
      stopped++
    },
  }),
  createBiquadFilter: () => ({ ...node(), frequency: cfg(), Q: {} }),
  createGain: () => ({ ...node(), gain: cfg() }),
  createStereoPanner: () => {
    const c = cfg()
    pan.push(c)
    return { ...node(), pan: c }
  },
}
const buffers = new Map(
  ['car-load.wav', 'twin.mp3'].map((k) => [k, { duration: 1 }]),
)
const g = {
  settings: { muted: false },
  audio: { engine: { ctx, running: true }, driving: { buffers } },
  photo: {},
  extreme: {},
  chase: { camera: new PerspectiveCamera() },
  renderPos: new Vector3(),
}
const run = { course: { medals: [41, 33, 27] }, started: true }
const channels = enginePass(g)
const samples = [-4, 0, 4].map((x) => ({
  position: new Vector3(x, 0, 0),
  speed: 10,
  brake: 0,
}))
for (let i = 0; i < 1000; i++) channels.update(samples, i / 60, run)
assert.ok(pan[0].value < 0 && pan[2].value > 0)
assert.equal(count, 3)
g.settings.muted = true
channels.update(samples, 17, run)
assert.equal(stopped, 3)
g.settings.muted = false
channels.update(samples, 17.1, run)
run.done = true
channels.update(samples, 28, run)
assert.equal(stopped, 6)
assert.equal(channels.count, 0)
console.log(
  'Passing engines · Doppler, panning, distance, bounded nodes, mute and finish',
)
