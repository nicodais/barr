import { Vector3 } from 'three/webgpu'

// Pick one mount for the whole take. A frame-by-frame decision would flip
// the shot left to right as soon as the driver starts to countersteer.
export function loadedWheel(history) {
  let side = 3,
    best = -1
  for (let j = 0; j < history.count; j++) {
    const state = history.frame(j)
    for (let i = 3; i >= 2; i--) {
      const w = state.wheels[i]
      if (!w.contact) continue
      const depth = Math.max(0, w.sink || 0)
      const score = depth * (1 + (w.bank || 0)) + 0.38 * (w.ridge || 0)
      if (score > best) {
        best = score
        side = i
      }
    }
  }
  return side
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
// Camera attached to a virtual outrigger just behind the loaded rear wheel.
// Keep some suspension travel in shot. Limit roll, follow the hub through
// a jump and clear the *rendered* ground along the sightline on a bank.
export function wheelCamera(ground) {
  const aim = new Vector3(),
    arm = new Vector3(),
    up = new Vector3()
  return (cam, p, index, bike, mount) => {
    const w = p.wheels[index]
    const sign = index === 3 ? 1 : -1
    const scale = bike ? 0.76 : 1
    const narrow = clamp((1.21 - cam.aspect) * 1.28, 0, 1)
    const range = scale * (1 + 0.37 * narrow) * Math.max(1, 0.431 / cam.aspect)
    if (mount) mount.getWorldPosition(aim)
    else
      aim
        .set(bike ? 0 : w.x, w.y, w.z)
        .applyQuaternion(p.rotation)
        .add(p.position)
    arm
      .set(sign * 1.26 * range, 0.174 * range, -0.998 * range)
      .applyQuaternion(p.rotation)
    up.set(0, 1, 0).applyQuaternion(p.rotation)
    cam.position.copy(aim).add(arm)
    arm.set(0, -0.029, 0.183 * scale).applyQuaternion(p.rotation)
    aim.add(arm)
    // A tumbling vehicle should keep the camera out of the chassis.
    // Take the same side horizontally for the overhead portion of a roll.
    if (up.y < 0.61) {
      arm.set(0, 0, 1).applyQuaternion(p.rotation)
      const r = Math.hypot(arm.x, arm.z)
      if (r > 0.001) {
        arm.multiplyScalar(1 / r)
        const a = clamp((0.61 - up.y) / 0.41, 0, 1)
        const z = arm.z,
          x = arm.x
        cam.position.x +=
          a * (aim.x + range * (sign * 1.49 * z - 1.23 * x) - cam.position.x)
        cam.position.z +=
          a * (aim.z + range * (-sign * 1.49 * x - 1.23 * z) - cam.position.z)
        cam.position.y +=
          a * (aim.y + range * (1.28 - 0.76 * up.y) - cam.position.y)
      }
    }
    for (let j = 2; j <= 8; j++) {
      const t = j / 8
      const x = aim.x + t * (cam.position.x - aim.x)
      const z = aim.z + t * (cam.position.z - aim.z)
      const y = ground(x, z) + 0.095 + 0.196 * t
      cam.position.y = Math.max(cam.position.y, aim.y + (y - aim.y) / t)
    }
    cam.up
      .set(0, 1, 0)
      .lerp(up, clamp(up.y * 0.42, 0, 0.42))
      .normalize()
    cam.fov = 51 + 6 * narrow
    cam.lookAt(aim)
    const b = bike ? p.wheels[index ^ 1] : w
    p.wheelDepth =
      w.contact && b.contact
        ? Math.max(0, Math.round(((w.sink || 0) + (b.sink || 0)) * 500))
        : null
    p.wheelIndex = index
  }
}
