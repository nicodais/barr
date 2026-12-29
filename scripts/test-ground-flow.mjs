import * as T from 'three/webgpu'
import assert from 'node:assert/strict'
import { groundFlow, flowGL } from '../src/ground-flow.js'
import { shutterAmount } from '../src/lens.js'

const c = new T.PerspectiveCamera(57, 1.7, 0.1, 1000)
const t = { speedKph: 101, verticalSpeed: 0, speed: 101 / 3.6, slipAngle: 0 }
const g = {
  view: { root: { visible: true } },
  renderPos: new T.Vector3(0, 0.87, 0),
  renderQuat: new T.Quaternion(),
  vehicle: { telemetry: t },
  chase: { camera: c },
  photo: {},
  extreme: {},
  visualContacts: Array.from({ length: 4 }, () => ({
    contact: true,
    normalY: 1,
    normalX: 0,
    normalZ: 0,
  })),
}
const flows = [groundFlow(g, true), groundFlow(g, false)]
assert.ok(!/let |fn |vec\df|inverseSqrt/.test(flowGL))

// Compare the projected motion of ground points to a finite translation
// of the camera. Includes a sideways slide, reversed yaw, portrait, and
// offsets applied by the phone framing code. Match both UV conventions.
const p = new T.Vector3()
const uv = (x, y, z, down) => {
  p.set(x, y, z).project(c)
  return new T.Vector2(0.5 + p.x * 0.5, 0.5 + p.y * (down ? -0.5 : 0.5))
}
let checked = 0
for (const aspect of [0.45, 1, 2.23])
  for (const shift of [-0.2, 0, 0.176]) {
    c.aspect = aspect
    c.updateProjectionMatrix()
    c.projectionMatrix.elements[8] = shift * 0.33
    c.projectionMatrix.elements[9] = shift
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert()
    for (const yaw of [0, 0.41, 1.38, 2.12, -0.67])
      for (const slip of [-0.84, 0, 0.32, 0.76]) {
        g.renderQuat.setFromAxisAngle(new T.Vector3(0, 1, 0), yaw)
        t.slipAngle = slip
        c.position.set(-1.4, 3.27, -7.3)
        c.lookAt(0.33, 0.46, 1.7)
        c.updateMatrixWorld()
        const amount = shutterAmount(g, true)
        const v = new T.Vector3(Math.sin(yaw - slip), 0, Math.cos(yaw - slip))
        for (const [i, flow] of flows.entries()) {
          const { velocity, plane } = flow.update(amount)
          for (const [x, z] of [
            [3, -2],
            [0, 11],
            [-4, 0.2],
            [8, 33],
            [0.44, -1],
          ]) {
            const initial = uv(x, 0, z, !i)
            const inv = plane.dot(new T.Vector3(initial.x, initial.y, 1))
            const predicted = initial
              .clone()
              .multiplyScalar(velocity.z)
              .add(velocity)
              .multiplyScalar(inv / (amount * 5.5))
            const dt = 1e-5
            const actual = uv(x - v.x * dt, 0, z - v.z * dt, !i)
              .sub(initial)
              .divideScalar(dt)
            assert.ok(actual.distanceTo(predicted) < 1e-6)
            checked++
          }
        }
      }
  }
g.chase.reducedMotion = true
for (const flow of flows) {
  flow.update(shutterAmount(g, true))
  assert.equal(flow.velocity.length() + flow.plane.length(), 0)
}
console.log(
  'Verified ' +
    checked +
    ' projected ground samples and both reduced motion paths.',
)
