import { loadBank } from './audio-bank.js'

// Everything uses the game's effects bus and its limiter. Do not connect
// to the speakers or change the music, dialogue or opposing engines.
export function driveVoices(bus, driver, loader = loadBank) {
  const ctx = bus.ctx
  const room = ctx.createBiquadFilter(),
    dry = ctx.createGain()
  const crosswind = ctx.createStereoPanner()
  const output = ctx.createGain()
  output.gain.value = 0
  room.type = 'highshelf'
  room.frequency.value = 848
  room.gain.value = 0
  room.connect(bus.world)
  dry.connect(room)
  crosswind.connect(room)
  output.connect(room)

  // Keep the original idle, throttle, intake and wind recordings, adjusting
  // only their output taps. A failed supplementary download keeps this mix.
  const inputs = []
  function tap(node, destination) {
    if (!node) return
    node.disconnect(bus.world)
    node.connect(destination)
    inputs.push(node)
  }
  tap(driver.engineFilter, dry)
  tap(driver.windGain, crosswind)
  tap(driver.pan, room)
  tap(driver.intakeLevel, room)
  tap(driver.exhaustLevel, room)

  // Three extra sustained voices. Reuse the gain and pan paths across
  // vehicle swaps. One-shot voices include the shift and suspension.
  const shots = new Set()
  const grain = ctx.createStereoPanner()
  grain.connect(output)
  const path = () => {
    const gain = ctx.createGain()
    gain.gain.value = 0
    return gain
  }
  const jet = path(),
    plate = path(),
    power = path()
  jet.connect(output)
  plate.connect(grain)
  power.connect(output)
  let engineClip = null,
    turbine = null,
    grains = null,
    clips = null,
    stopped = false
  let prev = null,
    started = false,
    last = -1,
    fatigue = 0,
    nonce = 0
  const ready = loader(ctx)
    .then((bank) => {
      if (!stopped) clips = bank
    })
    .catch(() => {
      // Optional layers can arrive late or be absent in a partial download.
      // The original engine and tyre mix remain fully playable.
    })

  function loop(buffer, node) {
    const src = ctx.createBufferSource()
    src.buffer = buffer
    src.loop = true
    src.connect(node)
    src.start(0)
    return src
  }
  function end(src) {
    if (!src) return
    src.stop()
    src.disconnect()
  }
  function strike(buffer, level, ratio, pan) {
    if (!buffer || level < 0.003 || shots.size >= 4) return
    const src = ctx.createBufferSource(),
      vol = ctx.createGain(),
      side = ctx.createStereoPanner()
    src.buffer = buffer
    src.playbackRate.value = ratio
    vol.gain.value = level
    side.pan.value = pan
    src.connect(vol).connect(side).connect(output)
    function close() {
      src.onended = null
      src.disconnect()
      vol.disconnect()
      side.disconnect()
      shots.delete(src)
    }
    src.onended = close
    shots.add(src)
    src.start()
  }
  function idle() {
    if (!started) return
    started = false
    prev = null
    end(engineClip)
    end(turbine)
    end(grains)
    engineClip = grains = turbine = null
    for (const src of shots) {
      src.stop()
      src.onended()
    }
    const t = ctx.currentTime
    power.gain.value = plate.gain.value = jet.gain.value = 0
    output.gain.setTargetAtTime(0, t, 0.012)
    room.gain.setTargetAtTime(0, t, 0.04)
    dry.gain.setTargetAtTime(1, t, 0.055)
    crosswind.pan.setTargetAtTime(0, t, 0.065)
    fatigue = 0
  }

  function update(s, dt) {
    if (stopped) return
    const now = ctx.currentTime,
      p = s.id
    if (!started) {
      started = true
      output.gain.setTargetAtTime(1, now, 0.042)
    }
    if (p !== prev) {
      end(engineClip)
      engineClip = null
      power.gain.setTargetAtTime(0, now, 0.012)
      fatigue = 0
      prev = p
    }
    // Most platforms give the control thread 30 to 120 updates a second.
    // Process impulses on every tick and smooth sustained voices at 30 Hz.
    if (clips && !engineClip) {
      turbine ||= loop(clips[10], jet)
      grains ||= loop(clips[9], plate)
      engineClip = loop(clips[p.loop], power)
      last = -1
    }
    if (last < 0 || now - last >= 0.03) {
      last = now
      dry.gain.setTargetAtTime(engineClip ? s.dry : 1, now, 0.039)
      room.gain.setTargetAtTime(-8.6 * s.cabin, now, 0.058)
      crosswind.pan.setTargetAtTime(s.wind, now, 0.105)
      if (engineClip) {
        jet.gain.setTargetAtTime(s.turboGain, now, 0.068)
        turbine.playbackRate.setTargetAtTime(s.turboRate, now, 0.087)
        // Grit is felt inside the cabin, even as high frequencies from
        // the engine and buffeting air roll off through the glass.
        const activity = (s.grit * 0.54 + s.rub * 0.42) * (1 + 0.81 * s.cabin)
        plate.gain.setTargetAtTime(activity, now, 0.061)
        grain.pan.setTargetAtTime(s.side * 0.71, now, 0.047)
        grains.playbackRate.setTargetAtTime(
          0.72 + s.grit * 0.63 + s.rub * 0.21,
          now,
          0.084,
        )
        power.gain.setTargetAtTime(s.revGain, now, 0.038)
        engineClip.playbackRate.setTargetAtTime(s.loopRate, now, 0.054)
      }
    }
    if (s.vent > 0.19)
      strike(clips?.[11], s.vent * 0.25, 1.17 - 0.12 * p.mass, 0.22)
    if (s.pop > 0.13)
      strike(
        clips?.[12],
        s.pop * 0.31,
        p.pitch * (0.98 + 0.07 * Math.sin(nonce++ * 1.8)),
        -0.09,
      )
    if (s.parking) strike(clips?.[5], 0.185, 1.17, 0.18)
    if (s.shift)
      strike(
        clips?.[6],
        (0.16 + 0.092 * s.gas) * (0.8 + 0.38 * s.cabin),
        s.shift > 0 ? 0.97 : 1.27,
        0.055,
      )
    if (s.thump) {
      strike(clips?.[4], s.thump * 0.46, 0.97 / p.mass, s.side * 0.44)
      strike(clips?.[7], s.thump * 0.19, 1.46 / p.mass, -s.side * 0.38)
      fatigue = 0.29
    }
    fatigue = Math.max(0, fatigue - dt)
    if (!fatigue && (s.flex > 0.205 || s.rub > 0.64)) {
      const shake = Math.min(1, s.flex + s.rub * 0.43)
      strike(
        s.rub > 0.64 ? clips?.[8] : clips?.[13],
        shake * (0.084 + 0.064 * s.cabin),
        (1.18 + 0.165 * Math.sin(nonce++ * 2.7)) / p.mass,
        s.side * 0.75,
      )
      fatigue = 0.28 + 0.24 * Math.abs(Math.sin(nonce * 2.464))
    }
  }
  function dispose() {
    if (stopped) return
    idle()
    for (const source of inputs) {
      source.disconnect()
      if (!driver.disposed) source.connect(bus.world)
    }
    for (const node of [dry, room, crosswind, output, jet, plate, power, grain])
      node.disconnect()
    stopped = true
    clips = null
  }
  return { update, idle, dispose, ready, driver }
}
