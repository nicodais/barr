import { Vector3, Quaternion } from 'three/webgpu'

const clamp = (a) => Math.max(0, Math.min(1, a))
function ease(x) {
  const t = clamp(x)
  return t * t * (3 - 2 * t)
}
export function carSample() {
  return {
    position: new Vector3(),
    rotation: new Quaternion(),
    heights: new Float32Array(4),
    travel: 0,
    speed: 0,
    slip: 0,
    steer: 0,
    brake: 0,
    contact: 0,
    gate: 0,
  }
}

// Smoothly distribute the difference to the advertised medal target.
// Preserve a standing start. Map each physics split to the new clock
// once so a driver and its timing display cannot diverge in a replay.
export function rawTime(clock, duration, recorded) {
  return Math.min(
    recorded,
    Math.max(0, clock + (recorded - duration) * ease(clock / duration)),
  )
}
function splitTime(t, duration, recorded) {
  let a = 0,
    b = duration
  for (let j = 0; j < 24; j++) {
    const mid = (a + b) * 0.5
    if (rawTime(mid, duration, recorded) < t) a = mid
    else b = mid
  }
  return (a + b) * 0.5
}

// A 15 Hz recording needs 26 bytes per pose. Positions, spring travel
// and rotation are interpolated directly on the 60 Hz race clock.
function line(data, start, count, splits, duration) {
  const recorded = splits.at(-1)
  const gates = splits.map((t) => splitTime(t, duration, recorded))
  gates[gates.length - 1] = duration
  const word = (i) => data.getInt16(i, true)
  const stride = 26,
    end = start + (count - 1) * stride
  if (count < 2 || word(start) !== 0 || word(end) !== Math.round(recorded * 60))
    throw Error('Bad race duration')
  const other = new Quaternion()
  function rotation(q, p) {
    q.set(word(p + 8), word(p + 10), word(p + 12), word(p + 14)).normalize()
  }
  // Most lookups need no search. Keep the bounds check for the final
  // shortened interval, device throttling and frame-by-frame replay.
  function sample(clock, out) {
    const tick = rawTime(clock, duration, recorded) * 60
    let i = start + stride * Math.min(count - 2, Math.floor(tick / 4))
    while (i > start && word(i) > tick) i -= stride
    while (i < end - stride && word(i + stride) < tick) i += stride
    const j = i + stride
    const f = clamp((tick - word(i)) / (word(j) - word(i)))
    const r = 1 - f
    const combined = (off) => word(i + off) * r + word(j + off) * f
    const tint = (off) =>
      data.getUint8(i + off) * r + data.getUint8(j + off) * f
    out.position.set(combined(2) / 48, combined(4) / 48, combined(6) / 48)
    rotation(out.rotation, i)
    rotation(other, j)
    out.rotation.slerp(other, f)
    out.travel =
      (data.getUint16(i + 16, true) * r + data.getUint16(j + 16, true) * f) / 32
    out.steer = (tint(18) - 127) / 180
    for (let k = 0; k < 4; k++) out.heights[k] = tint(19 + k) / 240 - 1
    const mask = data.getUint8((f < 0.5 ? i : j) + 23)
    out.contact = mask & 15
    out.brake = (mask >> 4) / 15
    const t = clamp(clock / duration)
    const adj = 1 + (6 * t * (1 - t) * (recorded - duration)) / duration
    out.speed = (tint(24) / 4.32) * adj
    out.slip = (tint(25) - 127) / 100
    let index = 0
    while (index < gates.length && clock >= gates[index]) index++
    out.gate = index
    return out
  }
  return { duration, recorded, gates, sample }
}
export function medalLines(raw, course) {
  const data = new DataView(raw)
  if (data.getUint32(0) !== 0x52554e32) throw Error('Unexpected sprint data')
  let i = 4
  const runs = course.medals.map((duration) => {
    const n = data.getUint16(i, true)
    i += 2
    const splits = course.gates.map(() => {
      const t = data.getUint16(i, true) / 60
      i += 2
      return t
    })
    const run = line(data, i, n, splits, duration)
    i += 26 * n
    return run
  })
  if (raw.byteLength !== i) throw Error('Sprint data stride mismatch')
  return runs
}

export function legProgress(course, index, pos) {
  const gate = course.gates[index]
  if (!gate) return course.length
  return (
    gate.length -
    gate.d +
    Math.min(
      gate.d - 0.001,
      Math.max(0, (pos.x - gate.px) * gate.dx + (pos.z - gate.pz) * gate.dz),
    )
  )
}
export function racePlace(run, pos, rivals) {
  if (run.done) return 4 - run.medal
  const score = legProgress(run.course, run.index, pos)
  let rank = 1
  for (const r of rivals) {
    if (legProgress(run.course, r.gate, r.position) > score + 0.15) rank++
  }
  return rank
}
