import * as T from 'three/webgpu'
import { kit, label } from './parts.js'
// Cockpit at a separate near scale in the driver view. The mount follows
// the live lens so a narrower phone keeps the full view of the road.
function trim() {
  const root = new T.Group(),
    wheel = new T.Group(),
    left = new T.Group(),
    right = new T.Group()
  const leather = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.86,
    metalness: 0.08,
  })
  const alloy = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.34,
    metalness: 0.77,
  })
  const stitch = new T.MeshBasicMaterial({ vertexColors: true })
  const dark = 0x191a1c,
    silver = 0x9b9992,
    orange = 0xef581a
  const k = kit()
  k.box(leather, 0x1e2024, [0, -1.11, -1.18], [11, 0.5, 0.48], 0.08)
  k.box(leather, 0x0d0c0c, [0, -0.89, -1.13], [9, 0.019, 0.14], 0.008)
  k.box(alloy, 0x968978, [0, -0.94, -0.93], [9, 0.026, 0.015], 0.005)
  k.box(leather, 0x131416, [0, -0.852, -1.11], [0.91, 0.28, 0.16], 0.07)
  k.box(
    leather,
    0x101114,
    [0, -0.694, -1.12],
    [0.91, 0.058, 0.198],
    0.025,
    [0.05, 0, 0],
  )
  // Recess the display only slightly under the sun visor. The complete
  // tachometer stays visible under the on-board projection at high speed.
  k.box(alloy, 0x706963, [0, -0.811, -1.019], [0.782, 0.179, 0.019], 0.009)
  k.box(leather, 0x0b0f12, [0, -0.811, -1.007], [0.758, 0.165, 0.008], 0.003)
  for (const sign of [-1, 1]) {
    k.box(
      leather,
      0x060606,
      [sign * 0.725, -0.929, -1.034],
      [0.303, 0.112, 0.141],
      0.025,
    )
    for (let i = 0; i < 5; i++)
      k.box(
        alloy,
        0x696460,
        [sign * 0.725, -0.893 - i * 0.019, -0.962],
        [0.283, 0.006, 0.039],
        0.002,
      )
    k.box(
      alloy,
      silver,
      [sign * 0.725, -0.914, -0.942],
      [0.068, 0.011, 0.017],
      0.002,
    )
  }
  k.finish(root, 'Dash')
  k.ring(leather, dark, [0, 0, 0], 0.319, 0.032, [0, 0, 0], 64)
  k.ring(alloy, 0x373737, [0, 0, 0.028], 0.324, 0.0035, [0, 0, 0], 64)
  k.tube(
    stitch,
    orange,
    [-0.012, 0.318, 0],
    [0.012, 0.318, 0],
    0.033,
    0.033,
    20,
  )
  for (const a of [0, Math.PI, Math.PI * 1.5]) {
    const u = Math.cos(a),
      v = Math.sin(a)
    k.box(
      alloy,
      0x636466,
      [u * 0.176, v * 0.176, -0.02],
      [0.258, 0.076, 0.013],
      0.006,
      [0, 0, a],
    )
    for (let i = 0; i < 3; i++) {
      const x = 0.143 + i * 0.046
      k.tube(
        leather,
        dark,
        [x * u, x * v, -0.009],
        [x * u, x * v, -0.007],
        0.011,
        0.011,
        12,
      )
    }
  }
  for (const s of [-1, 1])
    k.ellipsoid(
      leather,
      0x242527,
      [s * 0.295, 0.081, 0.001],
      [0.04, 0.067, 0.034],
      0,
    )
  k.tube(leather, 0x171619, [0, 0, -0.075], [0, 0, 0.004], 0.132, 0.097, 28)
  for (let i = -1; i <= 1; i++)
    k.box(
      stitch,
      orange,
      [i * 0.026, 0, 0.006],
      [0.013, 0.04, 0.004],
      0,
      [0, 0, -0.33],
    )
  k.finish(wheel, 'Wheel')
  root.add(wheel, left, right)
  for (const side of [left, right]) {
    const sign = side === left ? -1 : 1
    k.tube(
      leather,
      0x242227,
      [0.099 * sign, -1, -1],
      [-0.046 * sign, 1.25, -1],
      0.094,
      0.055,
    )
    k.tube(
      alloy,
      0x353436,
      [0.022 * sign, -1, -0.975],
      [-0.117 * sign, 1.25, -0.975],
      0.023,
    )
    k.tube(
      leather,
      0x454341,
      [0.03 * sign, -1, -1],
      [-0.094 * sign, 1.25, -1],
      0.018,
    )
    k.finish(side, 'A pillar')
  }
  const face = label(544, 112, (ctx, w, h) => {
    ctx.fillStyle = '#090e12'
    ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = i < 32 ? '#464f53' : '#b83924'
      ctx.fillRect(i * 13 + 9, 11, 10, 24)
    }
    ctx.fillStyle = '#dfd9c8'
    ctx.font = 'italic 900 44px Barlow,sans-serif'
    ctx.fillText('SHAMAL', 20, 89)
    ctx.font = '700 30px Barlow,sans-serif'
    ctx.fillText('RALLY   /   4WD', 341, 83)
  })
  const display = new T.Mesh(
    new T.PlaneGeometry(0.71, 0.146),
    new T.MeshBasicMaterial({ map: face }),
  )
  display.position.set(0, -0.81, -1.001)
  root.add(display)
  const rev = new T.Mesh(
    new T.PlaneGeometry(0.68, 0.026).translate(0.34, 0, 0),
    new T.MeshBasicMaterial({ color: 0xff7e36 }),
  )
  rev.position.set(-0.34, -0.766, -0.998)
  root.add(rev)
  root.traverse((o) => {
    o.castShadow = o.receiveShadow = false
  })
  return { root, wheel, left, right, rev }
}
export function cockpit(g, style) {
  let model
  return () => {
    const body = g.settings.vehicle.body
    const show =
      g.onboard &&
      style.view === 'cockpit' &&
      !g.highlights?.active &&
      !g.photo.active &&
      !g.choosing &&
      body !== 'moto' &&
      body !== 'buggy'
    if (!show) {
      if (model) model.root.visible = false
      return
    }
    if (!model) {
      model = trim()
      g.rig.scene.add(model.root)
    }
    const { root, wheel, left, right, rev } = model
    root.visible = true
    const c = g.chase.camera,
      m = c.projectionMatrix.elements
    root.quaternion.copy(c.quaternion)
    root.position.copy(c.position)
    root.scale.set(0.75 / m[5], 0.75 / m[5], 0.75)
    left.position.x = -c.aspect
    right.position.x = c.aspect
    wheel.position.set(
      -0.06,
      -0.995 - 0.009 * (g.vehicle.soil?.bank || 0),
      -0.734,
    )
    wheel.rotation.set(-0.16, 0, g.vehicle.steerAngle * 2.42)
    rev.scale.x = Math.min(1, 0.08 + (g.audio.rev || 0) * 0.92)
  }
}
