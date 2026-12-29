import { carSample } from './medal-lines.js'
import { Vector3, Quaternion } from 'three/webgpu'
const smooth = (x) => {
  const t = Math.min(1, Math.max(0, x))
  return t * t * (3 - 2 * t)
}

// Briefly frame all four staggered starting slots. Transition on race
// time, never on wall time. This remains fully drivable during the move.
// Leave the low, bonnet, wide, free-look and reduced-motion views alone.
export function gridCamera(g, ground) {
  const sample = carSample(),
    corner = new Vector3()
  const eye = new Vector3(),
    target = new Vector3(),
    start = new Quaternion()
  return (sweep, style) => {
    const sprint = g.sprint
    if (style !== 'sport' || !sprint?.pack?.racing || g.chase.reducedMotion)
      return
    const run = sprint.run
    if (!run || run.clock >= 3.25) return
    const blend =
      (1 - smooth(run.clock / 3.25)) *
      (1 - smooth(sweep / 0.48)) *
      (1 - smooth(Math.abs(g.chase.userYaw) / 0.29))
    if (blend <= 0.001) return
    const c = g.chase.camera,
      p = g.renderPos
    const fx = Math.sin(g.chase.yaw),
      fz = Math.cos(g.chase.yaw)
    const f = c.projectionMatrix.elements[0]
    const distance = Math.max(9.9, Math.min(26.5, 8.86 * f))
    const height = distance * (0.22 + 0.114 * smooth((f - 1.04) / 2))
    const offset = 1.6
    eye.set(
      p.x - distance * fx + offset * fz,
      p.y + height,
      p.z - distance * fz - offset * fx,
    )
    eye.y = Math.max(eye.y, ground(eye.x, eye.z) + 1.6)
    target.set(
      p.x + offset * fz + fx * 2,
      p.y + 0.67 + distance * 0.024,
      p.z - offset * fx + fz * 2,
    )
    start.copy(c.quaternion)
    c.position.lerp(eye, blend)
    c.lookAt(target)
    c.quaternion.slerp(start, 1 - blend)
    // Account for the game's capped camera arm in tall portrait
    // windows. Cover the actual cars, including a tilted pickup bed.
    const amount = blend * (1 - smooth((run.clock - 0.16) / 1.66))
    if (amount < 0.001) return
    c.updateMatrixWorld()
    let left = 1,
      right = -1
    const lines = sprint.pack.lines
    for (let i = 0; i < 3; i++) {
      lines[i].sample(run.clock, sample)
      for (let j = 0; j < 8; j++) {
        corner.set(
          (j & 1 ? 1 : -1) * 1.2,
          j & 2 ? 1.19 : -1.07,
          (j & 4 ? 1 : -1) * (i === 2 ? 1.78 : 2.74),
        )
        corner.applyQuaternion(sample.rotation).add(sample.position).project(c)
        left = Math.min(left, corner.x)
        right = Math.max(right, corner.x)
      }
    }
    // Keep the right-hand truck clear of the raised slide control on
    // compact landscape screens. Recover the normal view after launch.
    const short =
      (1 - smooth((innerHeight - 306) / 146)) * smooth((c.aspect - 1.2) / 0.42)
    const scale = Math.min(
      1,
      (1.846 - short * 0.196) / Math.max(0.01, right - left),
    )
    const lens = c.projectionMatrix.elements
    const change = 1 - amount * (1 - scale)
    lens[0] *= change
    lens[5] *= change
    lens[8] +=
      Math.max(
        -0.15,
        Math.min(0.15, (right + left) * 0.5 * scale + 0.065 * short),
      ) * amount
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert()
  }
}
