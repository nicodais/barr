import { driveline, response } from './audio-response.js'
import { driveVoices } from './audio-drive.js'

// Run through the existing world bus so master volume, pause, radio ducking
// and the effects slider govern every transient.
export function sandSound(g) {
  const level = new Float32Array(4)
  const engineState = driveline()
  let mix = null,
    bus = null,
    bands = [],
    cool = 0,
    air = 0
  function band(type, freq, q, pan) {
    const ctx = bus.ctx,
      src = bus.createNoiseSource(),
      filter = ctx.createBiquadFilter()
    const level = ctx.createGain(),
      panner = ctx.createStereoPanner()
    filter.type = type
    filter.frequency.value = freq
    filter.Q.value = q
    level.gain.value = 0
    panner.pan.value = pan
    src.connect(filter).connect(level).connect(panner).connect(bus.world)
    src.start(0, Math.random() * 0.9)
    return {
      level: level.gain,
      hz: filter.frequency,
      pan: panner.pan,
      close() {
        src.stop()
        src.disconnect()
        filter.disconnect()
        level.disconnect()
        panner.disconnect()
      },
    }
  }
  function rattle(force, side) {
    const ctx = bus.ctx
    for (const [delay, freq, len, weight] of [
      [0, 104, 0.225, 0.76],
      [0.043, 358, 0.067, 0.31],
      [0.092, 145, 0.135, 0.4],
    ]) {
      const src = bus.createNoiseSource(),
        eq = ctx.createBiquadFilter(),
        vol = ctx.createGain(),
        pan = ctx.createStereoPanner(),
        t = ctx.currentTime + delay
      pan.pan.value = side * clamp(1 - delay * 16, -1, 1)
      eq.type = 'bandpass'
      eq.Q.value = 2.25
      eq.frequency.setValueAtTime(freq, t)
      eq.frequency.exponentialRampToValueAtTime(freq * 0.48, t + len)
      vol.gain.value = 0
      vol.gain.setValueAtTime(0, t)
      vol.gain.linearRampToValueAtTime(force * weight, t + 0.008)
      vol.gain.exponentialRampToValueAtTime(0.0001, t + len)
      src.connect(eq).connect(vol).connect(pan).connect(bus.world)
      src.start(t, 0.17 + delay)
      src.stop(t + len + 0.01)
      src.onended = () => {
        src.disconnect()
        eq.disconnect()
        vol.disconnect()
        pan.disconnect()
      }
    }
  }
  function release() {
    mix?.dispose()
    mix = null
    engineState.id = null
    for (const b of bands) b.close()
    bands = []
    bus = null
    cool = air = 0
  }
  function update(dt, landing, silent) {
    const engine = g.audio.engine
    const driver = g.audio.driving
    if (
      bus &&
      (engine !== bus || (mix && (driver !== mix.driver || driver.disposed)))
    )
      release()
    if (driver?.disposed) return
    silent ||= !!(
      g.audio.muted ||
      g.audio.wrecked ||
      g.paused ||
      g.highlights?.active
    )
    if (silent && !bus) return
    if (!engine?.running || !engine.ctx.createStereoPanner) return
    if (engine.ctx.state && engine.ctx.state !== 'running') return
    if (bus !== engine) {
      bus = engine
      bands = [
        band('bandpass', 1750, 0.82, -0.83),
        band('bandpass', 1750, 0.82, 0.83),
        band('lowpass', 133, 0.82, 0),
        band('bandpass', 315, 0.61, 0.15),
      ]
    }
    const t = bus.ctx.currentTime,
      tele = g.vehicle.telemetry
    const speed = clamp(tele.speedKph / 120),
      slip = clamp(tele.slipAngle * 2.25, -1, 1)
    // Use the same continuous noise voices as the tyre hiss. Power
    // dissipated at the wheel determines the scrape and which side of
    // the cab it comes from. No per-slide audio sources or timers.
    const soil = g.vehicle.soil
    const wall = clamp((soil?.resistance || 0) * 0.42)
    const loose = clamp(soil?.discharge || 0)
    const bite = soil
      ? clamp(soil.drag * 0.39 + wall * 0.17) * clamp(soil.bank * 1.7)
      : 0
    let side = -slip
    if (soil && soil.work > 1) {
      const w = soil.wheels
      const bias = (w[0].work + w[2].work - w[1].work - w[3].work) / soil.work
      side = clamp(1.84 * bias, -1, 1)
    }
    const tone = engineState
    if (!silent) {
      response(tone, g, dt, landing, side)
      if (
        !mix &&
        driver &&
        bus.ctx.createBuffer &&
        bus.ctx.createBufferSource
      ) {
        mix = driveVoices(bus, driver)
      }
      mix?.update(tone, dt)
    } else {
      tone.id = null
      mix?.idle()
      air = cool = 0
    }
    const grain =
      tele.wheelsOnGround *
      0.25 *
      speed *
      (0.031 +
        0.066 * tele.surfaceSoftness +
        0.113 * Math.abs(slip) +
        0.165 * bite +
        0.061 * loose)
    level[0] = grain * (1 - 0.68 * side) * (1 - 0.39 * tone.cabin)
    level[1] = grain * (1 + 0.68 * side) * (1 - 0.39 * tone.cabin)
    level[2] =
      0.26 * speed * tele.wheelsOnGround * 0.25 +
      0.218 * bite +
      0.112 * wall +
      tone.rub * 0.38
    level[3] =
      0.022 +
      0.036 * (0.5 + 0.5 * Math.sin(t * 0.82)) +
      (tele.airborne ? 0.19 : 0.034) * speed +
      tone.gust
    level[3] *= 1 - 0.53 * tone.cabin
    bands[3].pan.setTargetAtTime(tone.wind, t, 0.088)
    for (let i = 0; i < 4; i++) {
      bands[i].level.setTargetAtTime(
        silent ? 0 : level[i],
        t,
        i === 3 ? 0.23 : 0.058,
      )
      bands[i].hz.setTargetAtTime(
        i === 3
          ? 238 + speed * 264
          : i === 2
            ? 93 + speed * 99 + bite * 45 - 26 * wall + 164 * tone.rub
            : 1420 + speed * 1520 - bite * 585 + 490 * Math.sin(t * 12 + i * 3),
        t,
        0.073,
      )
    }
    if (!silent) {
      cool = Math.max(0, cool - dt)
      if (!cool && air > 0.14 && landing > 0.17) {
        rattle(Math.min(0.93, 0.24 + landing * 0.71), slip)
        cool = 0.38
      }
      air = tele.airborne ? air + dt : 0
    }
  }
  update.dispose = release
  return update
}
function clamp(x, a = 0, b = 1) {
  return Math.min(b, Math.max(a, x))
}
