import { Vector3, Quaternion } from 'three/webgpu'
import { gapBetween, rivalClearance } from '../src/rival-clearance.js'
import assert from 'node:assert/strict'
const v = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)
const up = v(0, 1, 0),
  player = v(),
  car = { position: v(), rotation: new Quaternion() }
const rig = rivalClearance(),
  camera = { position: v(0, 2, -10) }
const rotation = new Quaternion()
let tests = 0,
  worst = 0
for (let i = 0; i < 1260; i++) {
  const u = v(Math.sin(i), Math.cos(i * 0.86), 0.64).normalize()
  const axis =
    i % 7
      ? v(0.23, Math.cos(i * 0.58), Math.sin(i * 1.9)).normalize()
      : u.clone().multiplyScalar(i % 2 ? 1 : -1)
  const d = v(
    6 * Math.cos(i * 0.4),
    4 * Math.sin(i * 0.37),
    3 * Math.sin(i * 0.94),
  )
  const other = 1.43
  const distance = gapBetween(d, u, -1.46, 7, axis, other)
  // Independent sweep along the shorter segment at 11.2 mm intervals.
  let sampled = Infinity
  const point = v()
  for (let j = 0; j <= 256; j++) {
    point.copy(d).addScaledVector(axis, other * (j / 128 - 1))
    const s = Math.max(-1.46, Math.min(7, point.dot(u)))
    sampled = Math.min(sampled, point.addScaledVector(u, -s).length())
  }
  assert.ok(distance <= sampled + 1e-6 && sampled - distance < 0.0056)
  worst = Math.max(worst, sampled - distance)
  tests++
}
rig.begin(camera, player, rotation, 'wagon')
for (const heading of [0, 1.57, 2.84, 4.73]) {
  car.rotation.setFromAxisAngle(up, heading)
  for (const [x, y, z, expected] of [
    [0, 1, -5, 0],
    [0, 0, 12, 1],
    [9, 1, -3, 1],
    [0, 0, 2.2, 0],
    [0, 7, -3, 1],
    [0, 0, 22, 1],
  ]) {
    car.position.set(x, y, z)
    assert.equal(rig.visibility(player, car, 0), expected)
  }
}
car.rotation.identity()
car.position.set(3, 0, 0)
assert.equal(rig.visibility(player, car, 0), 1)
car.position.set(0, 0, 4.5)
assert.equal(rig.visibility(player, car, 0, true), 1)
car.position.set(1.95, 0, 0)
assert.equal(rig.visibility(player, car, 0, true), 1)
car.position.set(0, 0, -4.55)
assert.ok(rig.visibility(player, car, 0, true) > 0.3)
console.log('Passing cameras and vehicle overlap', { tests, worst })
