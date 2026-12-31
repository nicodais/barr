import { Vector4, Vector3 } from 'three/webgpu'

const style = {
  wagon: [-0.007, -2.343, 0.842],
  suhail: [-0.007, -2.343, 0.842],
  pickup: [0.04, -2.495, 0.848],
  moto: [-0.09, -0.765, 0],
  buggy: [-0.022, -1.357, 0.485],
}

// The tail light stays on at night. Brake and handbrake boost the bulbs
// in either renderer, visible even from an external photo camera.
export function brakeLight(g) {
  const rear = new Vector4(),
    axis = new Vector4(),
    back = new Vector4()
  const p = new Vector3()
  const u = g.terrain.sand
  u.uBrakeOrigin = { value: rear }
  u.uBrakeSide = { value: axis }
  u.uBrakeBack = { value: back }
  let vehicle,
    lamps = []
  return () => {
    const tow = g.wear?.towProgress >= 0
    const q = tow ? g.view.root.quaternion : g.renderQuat,
      b = g.settings.vehicle.body
    if (g.view !== vehicle) {
      vehicle = g.view
      lamps = []
      vehicle.root.traverse((o) => {
        if (
          o.isMesh &&
          o.material?.emissiveIntensity === 0.36 &&
          !lamps.includes(o.material)
        )
          lamps.push(o.material)
      })
    }
    const [y, z, width] = style[b] || style.wagon
    const ctrl = g.highlights?.state?.control || g.input.vehicle
    // Pulse the existing tail lamps during roadside recovery. No new
    // materials, light sources or timers on the impact frame.
    const brake = tow
      ? g.chase.reducedMotion || (g.wear.towProgress * 6) % 1 < 0.45
      : ctrl.brake > 0.05 || ctrl.handbrake > 0.1
    const fade = Math.max(
      g.timeOfDay.state.night,
      1 - Math.min(1, Math.max(0, (g.sunDir.y + 0.084) * 3.8)),
    )
    const damage = g.extreme.enabled
      ? 100 - g.extreme.health
      : 100 - (g.wear?.health ?? 100)
    const lens =
      tow || damage < 60 ? 1 : 1 - 0.48 * Math.min(1, (damage - 60) / 32)
    const brightness =
      lens *
      ((brake ? 0.085 : 0.002) + fade * (brake ? 0.143 : 0.049)) *
      (b === 'moto' ? 0.61 : 1)
    for (const lamp of lamps)
      lamp.emissiveIntensity = lens * (brake ? 2.36 : 0.32 + 0.225 * fade)
    p.set(0, y, z)
      .applyQuaternion(q)
      .add(tow ? vehicle.root.position : g.renderPos)
    rear.set(
      p.x,
      p.y,
      p.z,
      (g.extreme.destroyed && !tow) || !vehicle.root.visible ? 0 : brightness,
    )
    p.set(1, 0, 0).applyQuaternion(q)
    axis.set(p.x, p.y, p.z, width)
    p.set(0, 0, -1).applyQuaternion(q)
    back.set(p.x, p.y, p.z, 0)
  }
}
