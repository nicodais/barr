import * as T from 'three/webgpu'
import { shutter } from '../src/lens.js'
import assert from 'node:assert/strict'
const c = new T.PerspectiveCamera(64, 1, 0.12, 2000)
const g = {
  settings: { vehicle: {} },
  renderQuat: new T.Quaternion(),
  renderPos: new T.Vector3(20, 31, -66),
  chase: { camera: c },
}
const p = new T.Vector3(),
  yaw = new T.Euler(0, 0, 0, 'YXZ')
let n = 0,
  peak = 0,
  open = 0
const subjects = [
  ['wagon', 1.136, 1.21, 2.56],
  ['pickup', 1.136, 1.21, 2.56],
  ['buggy', 1.05, 1.07, 1.92],
  ['moto', 0.51, 1.41, 1.31],
]
for (const [body, xh, yh, zh] of subjects) {
  g.settings.vehicle.body = body
  for (const top of [true, false]) {
    const focus = shutter(g, top)
    for (const aspect of [0.391, 0.766, 1.1, 1.97, 2.64])
      for (const depth of [4.74, 7.19, 11.4]) {
        c.aspect = aspect
        c.updateProjectionMatrix()
        c.projectionMatrix.elements[9] = 0.21
        c.projectionMatrix.elements[8] = -0.064
        c.position.copy(g.renderPos).add(new T.Vector3(1.19, 1.93, -depth))
        c.lookAt(g.renderPos)
        for (let i = 0; i <= 24; i++) {
          g.renderQuat.setFromEuler(
            yaw.set(
              0.5 * Math.sin(i),
              (i * Math.PI) / 12,
              0.8 * Math.cos(i * 0.55),
            ),
          )
          const f = focus()
          const metric = (x, y) =>
            ((x - f.x) / f.z) ** 4 + ((y - f.y) / f.w) ** 4
          for (const u of [-xh, xh])
            for (const v of [-1.19, yh])
              for (const w of [-zh, zh]) {
                p.set(u, v, w)
                  .applyQuaternion(g.renderQuat)
                  .add(g.renderPos)
                  .project(c)
                const m = metric(
                  0.5 + 0.5 * p.x,
                  0.5 + (top ? -0.5 : 0.5) * p.y,
                )
                peak = Math.max(peak, m)
                n++
                assert(m < 1.59)
              }
          const y = top ? 0.99 : 0.01
          if (metric(0.02, y) > 5.25 && metric(0.98, y) > 5.25) open++
        }
      }
  }
}
console.log('Shutter protection', {
  corners: n,
  peak,
  unobstructedEdges: open / (n / 8),
})
assert(open > (n / 8) * 0.72)
