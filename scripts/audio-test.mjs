import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { driveline, response } from '../src/audio-response.js'
import { decodeBank } from '../src/audio-bank.js'
import { driveVoices } from '../src/audio-drive.js'
import { sandSound } from '../src/sound.js'

function rig() {
  const wheels = Array.from({ length: 4 }, () => ({ compression: 0.25 }))
  const soil = {
    wheels: Array.from({ length: 4 }, () => ({ spinSlip: 0, work: 10 })),
    drag: 0.22,
    bank: 0.15,
    work: 40,
  }
  return {
    input: { vehicle: { throttle: 0.94, handbrake: 0 } },
    vehicle: {
      wheels,
      soil,
      telemetry: {
        rollAngle: 0,
        speedKph: 86,
        surfaceSoftness: 0.4,
        slipAngle: 0.33,
        wheelsOnGround: 4,
      },
    },
    audio: { body: 'wagon', rev: 0.72, gear: 3 },
    terrain: {
      sand: {
        uWind: { value: { x: 0.84, y: -0.23 } },
        uStormLift: { value: 0.3 },
      },
    },
    chase: {
      camera: { matrixWorld: { elements: [1, 0, 0, 0, 0, 0, 0, 0, 0] } },
    },
  }
}
function state(hz, upgrade = 0, id = 'wagon') {
  const g = rig()
  g.vehicle.boostLevel = upgrade
  g.audio.body = id
  const ctrl = driveline()
  for (let i = 0; i < hz; i++) response(ctrl, g, 1 / hz, 0, 0.32)
  return ctrl
}
const normal = state(60)
for (const hz of [12, 20, 30, 60, 90, 120]) {
  const tuned = state(hz, 2)
  assert(Math.abs(state(hz).boost - normal.boost) < 1e-7)
  assert(tuned.boost > normal.boost)
  assert(tuned.turboGain > normal.turboGain)
  const g = rig(),
    s = state(hz, 2)
  g.vehicle.boostLevel = 2
  const tick = (landing = 0) => response(s, g, 1 / hz, landing, 0.32)
  g.input.vehicle.throttle = 0
  tick()
  assert(s.vent > 0.28 && s.pop > 0.1)
  tick()
  assert(s.vent === 0 && s.pop === 0)
  g.audio.gear = 4
  tick()
  assert.equal(s.shift, 1)
  assert(s.dry < normal.dry)
  g.audio.gear = 3
  tick()
  assert.equal(s.shift, 0)
  g.vehicle.wheels[0].compression = 0.73
  g.input.vehicle.handbrake = 0.58
  tick(0.93)
  assert(s.thump > 0.6 && s.parking)
  tick(0.93)
  assert.equal(s.thump, 0)
  assert.equal(s.parking, false)
  g.onboard = true
  for (let i = 0; i < hz; i++) tick()
  assert(s.cabin > 0.97)
  const original = s.wind
  g.chase.camera.matrixWorld.elements[0] = -1
  tick()
  assert(s.wind > original)
  g.vehicle.soil.belly = 1
  g.vehicle.soil.churn = 0.94
  for (const tire of g.vehicle.soil.wheels) tire.spinSlip = 0.91
  tick()
  assert(s.grit > normal.grit && s.loopRate > normal.loopRate && s.rub > 0.75)
  g.vehicle.telemetry.airborne = true
  g.vehicle.telemetry.wheelsOnGround = 0
  tick()
  assert.equal(s.grit, 0)
  assert.equal(s.rub, 0)
  g.audio.body = 'moto'
  tick(0.96)
  assert(s.shift === 0 && s.cabin === 0 && s.thump === 0)
}
{
  const g = rig(),
    s = driveline()
  const tick = () => response(s, g, 1 / 30, 0, 0)
  tick()
  const normal = s.grit
  g.sceneryResponse = { stats: { knock: 0, rustle: 0.46 } }
  tick()
  assert(s.grit > normal && s.thump === 0)
  g.sceneryResponse.stats.knock = 0.89
  g.vehicle.telemetry.speedKph = 0
  tick()
  assert(s.thump > 0.75)
  tick()
  assert.equal(s.thump, 0)
}
const vehicles = ['wagon', 'pickup', 'suhail', 'moto', 'buggy']
assert.equal(new Set(vehicles.map((k) => state(30, 0, k).loopRate)).size, 5)

const links = new Map(),
  playing = new Set()
let peak = 0
function param() {
  return {
    value: 0,
    setTargetAtTime(v, t, tau) {
      assert(Number.isFinite(v) && Number.isFinite(t) && tau > 0)
      this.value = v
    },
  }
}
function node() {
  return {
    connect(to) {
      links.set(this, to)
      return to
    },
    disconnect(to) {
      if (to) assert.equal(links.get(this), to)
      links.delete(this)
    },
  }
}
const ctx = {
  currentTime: 0,
  createBuffer(channels, length, sr) {
    const pcm = new Float32Array(length)
    return {
      getChannelData: (k) => {
        assert.equal(k, 0)
        return pcm
      },
      duration: length / sr,
    }
  },
  createBufferSource() {
    return {
      ...node(),
      playbackRate: param(),
      start() {
        playing.add(this)
        peak = Math.max(peak, playing.size)
      },
      stop() {
        playing.delete(this)
      },
    }
  },
  createGain: () => ({ ...node(), gain: param() }),
  createStereoPanner: () => ({ ...node(), pan: param() }),
  createBiquadFilter: () => ({
    ...node(),
    gain: param(),
    frequency: param(),
    Q: param(),
  }),
}
const blob = readFileSync(
  new URL('../assets/field/audio-drive.bin', import.meta.url),
)
const raw = blob.buffer.slice(
  blob.byteOffset,
  blob.byteOffset + blob.byteLength,
)
const bank = await decodeBank(ctx, raw)
assert.equal(bank.length, 14)
assert(raw.byteLength < 420000)
for (const b of bank) {
  const pcm = b.getChannelData(0)
  assert(pcm.every((n) => Math.abs(n) <= 1))
  assert(pcm.some((n) => Math.abs(n) > 0.12))
}
for (const malformed of [raw.slice(3), raw.slice(0, -5), new ArrayBuffer(0)])
  await assert.rejects(() => decodeBank(ctx, malformed))
const bus = {
  ctx,
  world: node(),
  running: true,
  createNoiseSource: () => ctx.createBufferSource(),
}
const d = {
  engineFilter: node(),
  windGain: node(),
  pan: node(),
  intakeLevel: node(),
  exhaustLevel: node(),
}
for (const n of Object.values(d)) n.connect(bus.world)
const original = links.size
for (const broken of [false, true]) {
  const voice = driveVoices(bus, d, async () => {
    if (broken) throw Error('missing optional asset')
    return bank
  })
  await voice.ready
  const g = rig(),
    s = driveline()
  for (let i = 0; i < 800; i++) {
    const dt = 1 / 60
    ctx.currentTime += dt
    g.audio.gear = 3 + (i % 25 < 19 ? 0 : 1)
    g.audio.body = vehicles[Math.floor(i / 51) % vehicles.length]
    g.input.vehicle.throttle = i % 23 < 21 ? 0.94 : 0
    g.vehicle.soil.belly = i % 90 < 45 ? 0.76 : 0
    response(s, g, dt, 0.81, 0.59)
    voice.update(s, dt)
    assert(playing.size <= 7)
    if (i % 101 === 100) {
      voice.idle()
      assert.equal(playing.size, 0)
    }
  }
  voice.dispose()
  assert.equal(playing.size, 0)
  assert.equal(links.size, original)
  for (const n of Object.values(d)) assert.equal(links.get(n), bus.world)
}
assert.equal(peak, 7)

const g = rig()
g.audio.engine = bus
g.audio.driving = d
const sound = sandSound(g)
g.audio.muted = true
sound(1 / 30, 0, false)
assert.equal(playing.size, 0)
g.audio.muted = false
sound(1 / 30, 0, false)
assert.equal(playing.size, 4)
g.paused = true
sound(0, 0, false)
assert.equal(playing.size, 4)
sound.dispose()
assert.equal(playing.size, 0)
assert.equal(links.size, original)
console.log(
  'Nine recording excerpts, five mechanical effects, five engine mixes, cabin, load, steering, boost, shift, wheelspin, voice cap, missing asset, pause and disposal passed.',
)
