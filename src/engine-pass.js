import { Vector3 } from 'three/webgpu'

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const voices = [0.77, 0.968, 0.938]
const ratios = [9.15, 8.05, 10.34]
const gears = [4, 5, 4]

// Use radial velocity for pitch. The same car sounds different approaching
// the driver's door and dropping away behind the rear quarter.
export function passingTone(k, speed, closing, brake, distance, channel) {
  const top = gears[k] - 1,
    shift = speed / ratios[k]
  const gear = Math.min(top, Math.floor(shift))
  const load = clamp(shift - gear)
  const rev = gear ? 0.39 + 0.61 * load : load
  const doppler = 343 / (343 - clamp(closing, -48, 48))
  const volume =
    ((k === 2 ? 0.099 : 0.126) * clamp(1 - distance / 55) ** 2) /
    (1 + 0.007 * distance * distance)
  const open = clamp(speed * 0.21) * (1 - 0.64 * brake)
  channel.pitch =
    (k === 2 ? 1.24 + 0.83 * rev : 0.51 + 0.604 * rev) * voices[k] * doppler
  channel.gain = volume * (0.28 + 0.72 * open)
  channel.cutoff = clamp(
    (1170 + 2460 * open * rev) / (1 + 0.054 * distance),
    380,
    3540,
  )
  return channel
}

// One loop and one filtered pan per entrant sharing the player's decoded
// engine buffers. Silent without audio permission. No additional downloads.
export function enginePass(g) {
  let engine = null,
    time = -1
  const channels = []
  const offset = new Vector3()
  function stop() {
    for (const c of channels) {
      c.source.stop()
      c.source.disconnect()
      c.eq.disconnect()
      c.pan.disconnect()
      c.volume.disconnect()
    }
    channels.length = 0
    time = -1
    engine = null
  }
  function start(bus, buffers) {
    const ctx = bus.ctx
    engine = bus
    for (let i = 0; i < 3; i++) {
      const source = ctx.createBufferSource()
      source.buffer = buffers.get(i === 2 ? 'twin.mp3' : 'car-load.wav')
      source.loop = true
      const volume = ctx.createGain(),
        eq = ctx.createBiquadFilter(),
        pan = ctx.createStereoPanner()
      eq.type = 'lowpass'
      eq.Q.value = 0.53
      volume.gain.value = 0
      source.connect(eq).connect(volume).connect(pan).connect(bus.world)
      source.start(0, source.buffer.duration * (i + 1) * 0.149)
      channels.push({ source, volume, eq, pan, last: 0 })
    }
  }
  function update(samples, clock, run) {
    const bus = g.audio.engine
    const buffers = g.audio.driving?.buffers
    if (
      !bus?.running ||
      !bus.ctx.createStereoPanner ||
      !buffers?.get('car-load.wav') ||
      !buffers.has('twin.mp3') ||
      g.settings.muted ||
      g.choosing ||
      g.photo.active ||
      g.paused ||
      run.done ||
      !run.started ||
      g.highlights?.active ||
      g.extreme.destroyed
    ) {
      if (engine) stop()
      return
    }
    if (bus !== engine) {
      if (engine) stop()
      start(bus, buffers)
    }
    const dt = clock - time
    if (dt >= 0 && dt < 0.028) return
    const matrix = g.chase.camera.matrixWorld.elements
    const now = bus.ctx.currentTime
    for (let i = 0; i < 3; i++) {
      const c = channels[i],
        r = samples[i]
      offset.subVectors(r.position, g.renderPos)
      const distance = Math.max(0.1, offset.length())
      const closing =
        time < 0 || dt <= 0 || dt > 0.22 ? 0 : (c.last - distance) / dt
      passingTone(i, r.speed, closing, r.brake, distance, c)
      const pan =
        (offset.x * matrix[0] + offset.y * matrix[1] + offset.z * matrix[2]) /
        (distance + 1)
      const fade = clamp((run.course.medals[i] - clock + 0.33) / 0.5)
      c.source.playbackRate.setTargetAtTime(c.pitch, now, 0.067)
      c.eq.frequency.setTargetAtTime(c.cutoff, now, 0.11)
      c.volume.gain.setTargetAtTime(c.gain * fade, now, 0.073)
      c.pan.pan.setTargetAtTime(clamp(pan, -0.84, 0.84), now, 0.056)
      c.last = distance
    }
    time = clock
  }
  return {
    update,
    stop,
    get count() {
      return channels.length
    },
  }
}
