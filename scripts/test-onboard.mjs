import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import { onboard } from '../src/onboard.js'

let count = 0
for (const aspect of [0.465, 1.32, 2.23])
  for (const body of ['wagon', 'suhail', 'pickup', 'buggy', 'moto']) {
    const c = new T.PerspectiveCamera(67, aspect, 0.3, 3000)
    const tele = { speedKph: 110, rolledOver: false, slipAngle: 0 }
    const g = {
      settings: { vehicle: { body } },
      chase: { camera: c, userYaw: 0, reducedMotion: false, compression: 0 },
      vehicle: { telemetry: tele },
      view: {},
      renderPos: new T.Vector3(3, 12, 68),
      renderQuat: new T.Quaternion(),
    }
    const ride = onboard(g, () => 6)
    for (const side of [-1, 1]) {
      for (const grade of [-0.61, -0.25, 0, 0.12, 0.51]) {
        g.renderQuat.setFromEuler(new T.Euler(-grade, 1.1, side * 0.46, 'YXZ'))
        tele.slipAngle = side * 0.53
        tele.airborne = grade < -0.25
        assert.equal(ride(0.033, true, 0.8, true), true)
        const direction = c.getWorldDirection(new T.Vector3())
        const forward = new T.Vector3(0, 0, 1).applyQuaternion(g.renderQuat)
        assert.ok(direction.dot(forward) > 0.87)
        assert.ok(c.position.distanceTo(g.renderPos) < 1.65)
        const local = c.position
          .clone()
          .sub(g.renderPos)
          .applyQuaternion(g.renderQuat.clone().invert())
        assert.ok(local.z > 0.12 && local.y > 0.4)
        const aim = c.position.clone().addScaledVector(direction, 10)
        assert.ok(Math.abs(aim.project(c).y) < 1e-6)
        assert.ok(c.projectionMatrixInverse.elements.every(Number.isFinite))
        count++
      }
    }
    tele.rolledOver = true
    assert.equal(ride(0.02, true, 0.6, false), false)
    assert.equal(g.onboard, false)
    assert.equal(c.fov, 67)
  }
console.log(
  'Onboard camera ·',
  count,
  'views, banks, jumps, reduced clearance and rollover exit',
)
