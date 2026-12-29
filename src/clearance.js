import { Vector3, Quaternion } from 'three/webgpu'
// Project only rocks near the arm onto its vertical plane. The shoulders
// taper towards the sides of the frame. A rock next to the car, behind
// the lens or beneath the view does not demand a steep camera angle.
export function rockAngle(rocks, base, dx, dz, flat, initial) {
  let angle = 0
  if (!rocks) return angle
  for (let i = 0; i < rocks.length; i++) {
    const r = rocks[i],
      x = r.x - base.x,
      z = r.z - base.z
    const range = r.radius + flat + 1.1
    if (x * x + z * z > range * range) continue
    const along = x * dx + z * dz
    if (along < 0.65 || along > flat + r.radius) continue
    const across = Math.abs(x * dz - z * dx) / (r.radius + 1.08)
    if (across >= 1) continue
    const edge = Math.sqrt(1 - across * across)
    const height =
      r.top +
      Math.min(1.66, 0.25 + 0.46 * r.radius) -
      base.y -
      (1 - edge) * r.radius
    const front = Math.min(flat, along) - r.radius * 0.32 * edge
    const pitch = Math.atan2(height, Math.max(1.8, front))
    const fade = Math.min(
      1,
      2.45 * edge * edge,
      (flat + r.radius - along) / 2.13,
    )
    angle = Math.max(angle, (pitch - initial) * fade)
  }
  return angle
}

// Swing the chase arm up and over a fixed obstacle. Rotate both the lens and
// its position about the vehicle, keeping the centre of the car on the same
// pixel. Only the normal chase views use this. The photo lens is free.
export function chaseClearance(g, sim) {
  const anchor = new Vector3(),
    dir = new Vector3(),
    offset = new Vector3(),
    axis = new Vector3()
  const turn = new Quaternion()
  const ray = new sim.Ray(anchor, dir)
  const flags =
    (sim.QueryFilterFlags?.ONLY_FIXED || 0) |
    (sim.QueryFilterFlags?.EXCLUDE_SENSORS || 0)
  let adjust = 0
  return (dt, reset = false) => {
    if (reset) adjust = 0
    if (!dt) return
    const c = g.chase.camera
    anchor.copy(g.renderPos)
    anchor.y += 0.17
    offset.subVectors(c.position, anchor)
    const length = offset.length(),
      flat = Math.hypot(offset.x, offset.z)
    if (length < 1.6 || flat < 0.05 || length > 32) {
      adjust = 0
      return
    }
    const dx = offset.x / flat,
      dz = offset.z / flat
    const initial = Math.atan2(offset.y, flat),
      max = Math.max(0, 1.426 - initial)
    // One cheap query in clear terrain. Only test other elevations when
    // an object actually interrupts the line from the truck to the lens.
    const blocked = (angle) => {
      const y = initial + angle,
        d = Math.cos(y)
      dir.set(dx * d, Math.sin(y), dz * d)
      const hit = g.world.castRay(
        ray,
        length + 0.59,
        true,
        flags,
        undefined,
        undefined,
        g.vehicle.body,
      )
      return hit && hit.timeOfImpact > 0.065
    }
    const min = rockAngle(g.terrain?.chaseRocks, anchor, dx, dz, flat, initial)
    let tilt = Math.min(max, Math.max(min, adjust * Math.exp(-dt * 3.8)))
    if (tilt < 0.0015) tilt = 0
    if (blocked(tilt)) {
      let low = tilt
      // Increase pitch until clear, refining only the final step. There
      // are no scene traversals or per-rock triangle tests on the JS side.
      for (let i = 0; i < 7 && tilt < max; i++) {
        tilt = Math.min(max, tilt + 0.245)
        if (!blocked(tilt)) {
          for (let j = 0; j < 2; j++) {
            const mid = (low + tilt) * 0.5
            if (blocked(mid)) low = mid
            else tilt = mid
          }
          tilt = Math.min(max, tilt + 0.04)
          break
        }
        low = tilt
      }
    }
    adjust = tilt
    if (!tilt) return
    turn.setFromAxisAngle(axis.set(-dz, 0, dx), tilt)
    c.position.copy(offset).applyQuaternion(turn).add(anchor)
    c.quaternion.premultiply(turn)
  }
}
