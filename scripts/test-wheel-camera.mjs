import assert from 'node:assert/strict'
import { Euler, PerspectiveCamera, Vector3 } from 'three/webgpu'
import { wheelCamera, loadedWheel } from '../src/wheel-camera.js'
import { pose, History } from '../src/recorder.js'

const h = new History()
h.count = 21
const w = (i, k) => h.frame(i).wheels[k]
for (let j = 0; j < h.count; j++)
  for (const k of [2, 3])
    Object.assign(w(j, k), {
      contact: true,
      sink: 0.04,
      bank: 0.27,
      ridge: 0.058,
    })
w(3, 2).sink = 0.072
w(7, 3).ridge = 0.106
w(9, 3).contact = false
w(9, 3).sink = 0.25
assert.equal(loadedWheel(h), 2)
w(7, 3).bank = 0.996
assert.equal(loadedWheel(h), 3)
const c = new PerspectiveCamera(55, 1, 0.2, 2300)
const p = pose(),
  angles = new Euler(0, 0, 0, 'YXZ'),
  v = new Vector3(),
  axle = new Vector3()
let maxX = 0,
  maxY = 0,
  minGround = 1e5,
  bad = 0,
  poses = 0
for (const bike of [false, true])
  for (const index of [2, 3]) {
    const sc = bike ? 0.76 : 1
    const wheel = p.wheels[index],
      sign = index === 2 ? -1 : 1
    Object.assign(wheel, {
      x: 0.92 * sign,
      y: -0.56 * sc,
      z: -1.46 * sc,
      sink: 0.084,
    })
    Object.assign(p.wheels[index ^ 1], { sink: 0.076 })
    for (let j = -8; j <= 8; j++)
      for (let i = -6; i <= 6; i++) {
        const roll = 0.108 * j,
          pitch = i * 0.097
        p.rotation.setFromEuler(angles.set(pitch, 0.25 * j + 0.36 * i, roll))
        const n = v.set(0, 1, 0).applyQuaternion(p.rotation)
        const ground = (x, z) => -(x * n.x + z * n.z) / n.y
        const lens = wheelCamera(ground)
        for (const air of [0, 4.6]) {
          p.position.copy(n).multiplyScalar(0.907 * sc + air)
          wheel.contact = p.wheels[index ^ 1].contact = air === 0
          axle
            .set(bike ? 0 : wheel.x, wheel.y, wheel.z)
            .applyQuaternion(p.rotation)
            .add(p.position)
          for (const aspect of [0.36, 0.425, 0.56, 0.791, 1, 1.4, 1.89, 2.67]) {
            c.aspect = aspect
            lens(c, p, index, bike)
            c.updateProjectionMatrix()
            c.updateMatrixWorld()
            minGround = Math.min(
              minGround,
              c.position.y - ground(c.position.x, c.position.z),
            )
            assert.equal(p.wheelDepth, air === 0 ? (bike ? 80 : 84) : null)
            for (let a = 0; a < 24; a++) {
              const theta = (a * Math.PI) / 12
              const pos = axle
                .clone()
                .add(
                  new Vector3(
                    0.13 * sc * sign,
                    Math.sin(theta) * 0.42 * sc,
                    Math.cos(theta) * 0.42 * sc,
                  ).applyQuaternion(p.rotation),
                )
                .project(c)
              maxX = Math.max(maxX, Math.abs(pos.x))
              maxY = Math.max(maxY, Math.abs(pos.y))
              if (
                Math.abs(pos.x) > 0.99 ||
                Math.abs(pos.y) > 0.99 ||
                !(pos.z > 0 && pos.z < 1)
              )
                bad++
            }
            poses++
          }
        }
      }
  }
console.log('Wheel view across banks, jumps, front and back slopes', {
  poses,
  maxX,
  maxY,
  bad,
  minGround,
})
assert.ok(minGround > 0.29 && bad === 0)
