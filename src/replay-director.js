// Plan the edit once, on entering replay. Seeking to a timestamp always
// gives the same angle, including during export. The middle shot uses a
// fixed trackside camera and a panning telephoto lens.
import { Vector3 } from 'three/webgpu'
const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
const ease = (x) => x * x * (3 - 2 * x)

function station(history, ground, from, to, p, fx, fz, radius, side) {
  const x = p.x + fz * side * radius,
    z = p.z - fx * side * radius
  let y = Math.max(ground(x, z) + 1.27, p.y + 0.27)
  let closest = Infinity
  // Find one eye height that clears the entire pass. Adjusting for the
  // current frame alone makes the spectator rise up and down as the car
  // crosses the crest. Prefer the lower angle when both views are clear.
  for (
    let i = history.index(from);
    i <= Math.min(history.count - 1, history.index(to) + 1);
    i++
  ) {
    const q = history.frame(i).position
    const a = x - q.x,
      b = z - q.z
    const d = Math.hypot(a, b)
    closest = Math.min(closest, d)
    const steps = clamp(Math.ceil(d / 1.55), 8, 34)
    for (let j = 1; j < steps; j++) {
      const u = j / steps
      const line = ground(q.x + a * u, q.z + b * u) + 0.09 + 0.22 * u
      y = Math.max(y, q.y + (line - q.y) / u)
    }
  }
  return {
    eye: new Vector3(x, y, z),
    side,
    closest,
    cost: y - p.y + 4 * Math.max(0, radius * 0.83 - closest),
  }
}

export function directClip(history, ground) {
  if (history.count < 3 || history.duration < 2.8) return null
  const start = history.from,
    end = history.to
  const duration = end - start
  let event = 0,
    peak = -1,
    energy = 0
  const length = clamp(duration * 0.34, 1.8, 2.75)
  const middle = (start + end) * 0.5
  for (let i = 0; i < history.count; i++) {
    const f = history.frame(i),
      t = f.telemetry
    const speed = clamp(t.speedKph / 82, 0, 1.2)
    const turn = clamp(Math.abs(t.slipAngle) * 1.93, 0, 1)
    let wall = 0
    for (const w of f.wheels)
      wall = Math.max(wall, (w.bank || 0) * clamp(w.press || 0, 0, 1))
    const impact = clamp((t.landingImpact || 0) * 0.19, 0, 1)
    const air = t.airborne
      ? 0.59 + Math.min(0.31, Math.abs(t.verticalSpeed) * 0.026)
      : 0
    // Integrate over several frames: ignore a momentary burst of slip
    // as the wheels touch down or cross a hard patch.
    const force =
      speed * (0.13 + 0.55 * turn + 0.39 * wall + air) + impact * 0.74
    energy += 0.3 * (force - energy)
    const score = energy * (1 - (0.27 * Math.abs(f.time - middle)) / duration)
    if (score > peak) {
      peak = score
      event = i
    }
  }
  if (peak < 0.063) return null
  const half = length * 0.5
  const center = clamp(
    history.frame(event).time - 0.08,
    start + half,
    end - half,
  )
  let from = center - half,
    to = center + half
  if (from - start < 1.27) from = start
  if (end - to < 1.27) to = end
  const focus = history.frame(history.index(center))
  const at = (t) => history.frame(history.index(t)).position
  const before = at(center - 0.44),
    after = at(center + 0.44)
  const dx = after.x - before.x,
    dz = after.z - before.z,
    d = Math.hypot(dx, dz)
  if (d < 1.5) return null
  const radius = clamp(10 + d * 0.42, 12, 24)
  const a = station(
    history,
    ground,
    from,
    to,
    focus.position,
    dx / d,
    dz / d,
    radius,
    1,
  )
  const b = station(
    history,
    ground,
    from,
    to,
    focus.position,
    dx / d,
    dz / d,
    radius,
    -1,
  )
  const selected = a.cost <= b.cost ? a : b
  if (selected.closest < 6 || selected.cost > radius * 1.45) return null
  return { from, to, radius, center, ...selected }
}

export function framePass(c, take, p, heading, tilt, size, speed, aim) {
  const { eye, radius } = take
  c.position.copy(eye)
  const distance = eye.distanceTo(p)
  // Give the outside wheels enough room in portrait. Keep the framing
  // wider at either end so the car grows into the shot as it approaches.
  const near = Math.max(5.15, 6.92 / Math.max(0.23, c.aspect)) * size
  const span = near * clamp(0.84 + (0.24 * distance) / radius, 1, 1.67)
  const lead = 0.27 * speed * size
  aim.set(
    p.x + Math.sin(heading) * lead,
    p.y + 0.16 * size + tilt * lead,
    p.z + Math.cos(heading) * lead,
  )
  c.fov = clamp((360 / Math.PI) * Math.atan2(span * 0.5, distance), 4.6, 103)
  c.lookAt(aim)
}

export function craneProgress(time, start, end) {
  return ease(clamp((time - start) / Math.max(0.01, end - start), 0, 1))
}
