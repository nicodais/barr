import { Vector3 } from 'three/webgpu'

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))
const ease = (current, desired, rate, dt) =>
  current + (desired - current) * (1 - Math.exp(-rate * dt))
const mounts = {
  wagon: [0.992, 0.865],
  suhail: [0.992, 0.865],
  pickup: [1.065, 0.995],
  buggy: [0.566, 0.333],
  moto: [0.496, 0.162],
}
const up = new Vector3(0, 1, 0)

// Keep chase.update running underneath the mount. Looking round, opening
// photo mode, or switching views never feeds the on-board pose back into
// the spring arm. Perspective changes expire on the next chase update.
export function onboard(g, ground) {
  const aim = new Vector3(),
    forward = new Vector3(),
    roof = new Vector3(),
    p0 = new Vector3()
  let pitch = 0,
    yaw = 0,
    roll = 0,
    speed = 0,
    offset = 0,
    clock = 10,
    kick = 0,
    body
  return (dt, enabled, impact, reset, response) => {
    const t = g.vehicle.telemetry
    const p = g.renderPos,
      rot = g.renderQuat,
      c = g.chase.camera
    const key = g.settings.vehicle.body
    const [height, z] = mounts[key] || mounts.wagon
    const reduced = g.chase.reducedMotion
    forward.set(0, 0, 1).applyQuaternion(rot)
    roof.set(0, 1, 0).applyQuaternion(rot)
    if (
      !enabled ||
      roof.y < 0.18 ||
      t.rolledOver ||
      Math.abs(forward.y) > 0.946
    ) {
      body = null
      g.onboard = false
      return false
    }
    g.onboard = true
    const cut = reset || body !== g.view
    body = g.view
    const dx = forward.x,
      dz = forward.z
    const dir = Math.atan2(dx, dz)
    const mountPitch = Math.asin(clamp(forward.y, -1, 1))
    const ratio = clamp(t.speedKph / 147, 0, 1)
    const look = 9 + ratio * 15
    const y = ground(p.x + Math.sin(dir) * look, p.z + Math.cos(dir) * look)
    const grade = Math.atan2(y + 0.88 - p.y, look)
    // Read a crest just before the wheels fall away, then follow the arc
    // without pitching down as violently as the free-falling chassis.
    const bias = clamp(grade - mountPitch, -0.45, 0.25)
    const lean = mountPitch + bias * (t.airborne ? 0.56 : 0.35)
    const targetPitch = clamp(lean, mountPitch - 0.2, mountPitch + 0.134)
    const pan =
      clamp(g.chase.userYaw * 0.72, -0.94, 0.94) -
      clamp(t.slipAngle, -0.87, 0.87) * (0.11 + 0.22 * ratio)
    const load = reduced ? 0 : clamp(g.chase.compression, -1, 1)
    const desiredRoll = reduced ? 0.17 : t.airborne ? 0.38 : 0.62
    const bank = Math.atan2(roof.x * dz - roof.z * dx, roof.y)
    if (cut) {
      roll = bank * desiredRoll
      yaw = pan
      pitch = targetPitch
      speed = ratio
      offset = load
      kick = 0
      clock = 10
    }
    pitch = ease(pitch, targetPitch, reduced ? 7 : 14, dt)
    roll = ease(roll, bank * desiredRoll, 9, dt)
    yaw = ease(yaw, pan, 10, dt)
    speed = ease(speed, ratio, 4, dt)
    offset = ease(offset, load, 7, dt)
    if (impact > 0.115) {
      clock = 0
      kick = clamp(impact, 0, 1)
    }
    clock += dt
    const bump = reduced
      ? 0
      : kick * Math.sin(clock * 21) * Math.exp(-11 * clock)
    const right = key === 'buggy' ? 0.178 : 0
    p0.set(
      right + (response?.sway || 0) * 0.18,
      height - 0.044 * bump - (response?.drop || 0) * 0.25,
      z,
    )
      .applyQuaternion(rot)
      .add(p)
    p0.y = Math.max(p0.y, ground(p0.x, p0.z) + 0.35)
    c.position.copy(p0)
    const vertical =
      clamp(pitch, mountPitch - 0.265, mountPitch + 0.195) -
      (key === 'moto' ? 0.102 : 0.081) -
      0.031 * bump -
      0.014 * offset -
      (response?.recoil || 0) * 0.023
    const a = dir + yaw
    aim
      .set(
        Math.sin(a) * Math.cos(vertical),
        Math.sin(vertical),
        Math.cos(a) * Math.cos(vertical),
      )
      .add(c.position)
    c.up.copy(up)
    c.lookAt(aim)
    c.rotateZ(clamp(roll + (response?.roll || 0) * 0.55, -0.62, 0.62))
    const portrait = clamp(1.26 - c.aspect, 0, 1)
    const fov =
      60 + 25 * portrait + (reduced ? 0 : 11 * speed) + (key === 'moto' ? 4 : 0)
    const lens = 1 / Math.tan((fov * Math.PI) / 360)
    c.projectionMatrix.elements[5] = lens
    c.projectionMatrix.elements[0] = lens / c.aspect
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert()
    c.updateMatrixWorld()
    return true
  }
}
