import { Matrix4, Quaternion, Vector3 } from 'three/webgpu'

// Rejoin inside the last gate. A banked checkpoint can run from a flat
// saddle to a steep dune face. Test the approximate four tyre positions
// and favour a level, untwisted landing near the middle of the flags.
export function rejoin(run, height) {
  const q = run.target
  const prev = run.course.gates[run.index - 1]
  const straight = prev || q
  const half = prev?.r || 0
  let best
  for (const offset of [0, -0.26, 0.26, -0.53, 0.53, -0.78, 0.78]) {
    const side = half * offset
    const x = q.px + straight.dz * side,
      z = q.pz - straight.dx * side
    const yaw = Math.atan2(q.x - x, q.z - z)
    const fx = Math.sin(yaw),
      fz = Math.cos(yaw)
    const y = height(x, z)
    const sample = (a, b) => height(x + fx * a + fz * b, z + fz * a - fx * b)
    const fl = sample(1.45, 0.93),
      fr = sample(1.45, -0.93),
      rl = sample(-1.45, 0.93),
      rr = sample(-1.45, -0.93)
    const pitch = (fl + fr - rl - rr) / 5.8
    const bank = (fl + rl - fr - rr) / 3.72
    const twist = Math.abs(fl + rr - fr - rl)
    const slope = Math.hypot(pitch, bank)
    const clearance = Math.max(0, (fl + fr + rl + rr) / 4 - y)
    const cost =
      1.18 * slope +
      Math.abs(bank) * 0.56 +
      twist * 1.4 +
      clearance +
      Math.abs(offset) * 0.29
    if (!best || cost < best.cost)
      best = { cost, x, y, z, yaw, fx, fz, pitch, bank, slope, clearance }
    if (!half || cost < 0.118) break
  }
  const { fx, fz, bank, pitch, slope, x, z, yaw, clearance } = best
  const forward = new Vector3(fx, pitch, fz).normalize()
  const up = new Vector3(
    -pitch * fx - bank * fz,
    1,
    -pitch * fz + bank * fx,
  ).normalize()
  const side = new Vector3().crossVectors(up, forward).normalize()
  const rotation = new Quaternion().setFromRotationMatrix(
    new Matrix4().makeBasis(side, up, forward),
  )
  return {
    x,
    z,
    yaw,
    rotation,
    height: best.y + 1.15 * Math.hypot(1, slope) + Math.min(0.42, clearance),
  }
}
