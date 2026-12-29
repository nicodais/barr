import { chaseClearance } from '../src/clearance.js'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three/webgpu'
const sim = {
  Ray: class {
    constructor(origin, dir) {
      this.origin = origin
      this.dir = dir
    }
  },
  QueryFilterFlags: { ONLY_FIXED: 1, EXCLUDE_SENSORS: 4 },
}
const c = new PerspectiveCamera(63, 1.8, 0.1, 600)
const p = new Vector3(15, 4, 5),
  anchor = p.clone()
anchor.y += 0.17
let obstacle = 0,
  count = 0
const body = {}
const g = {
  chase: { camera: c },
  renderPos: p,
  vehicle: { body },
  world: {
    castRay(r, len, solid, flags, a, b, exclude) {
      count++
      assert.equal(exclude, body)
      assert.equal(flags, 5)
      const dist = -4 / r.dir.z
      if (r.dir.z < 0 && dist <= len && r.dir.y * dist < obstacle)
        return { timeOfImpact: dist }
      return null
    },
  },
}
function setup() {
  c.position.copy(p).add(new Vector3(1.4, 2.13, -9))
  c.lookAt(p.x + 0.1, p.y + 0.61, p.z + 1)
  c.rotateZ(0.062)
  c.updateMatrixWorld()
}
for (const hz of [20, 30, 60, 120]) {
  const clear = chaseClearance(g, sim)
  obstacle = 0
  count = 0
  setup()
  const original = c.position.clone(),
    centre = anchor.clone().project(c),
    length = anchor.distanceTo(original)
  clear(1 / hz)
  assert.equal(count, 1)
  assert.deepEqual(c.position, original)
  for (const h of [1.4, 3, 4.5, 8, 17]) {
    setup()
    obstacle = h
    clear(1 / hz)
    c.updateMatrixWorld()
    assert.ok(anchor.clone().project(c).distanceTo(centre) < 1e-6)
    assert.ok(Math.abs(c.position.distanceTo(anchor) - length) < 1e-6)
    const ray = c.position.clone().sub(anchor)
    assert.ok(ray.z > -4 || ray.y * (-4 / ray.z) > obstacle)
  }
  obstacle = 0
  let last = c.position.y
  for (let i = 0; i < hz * 2; i++) {
    setup()
    clear(1 / hz)
    assert.ok(c.position.y <= last + 1e-4)
    last = c.position.y
  }
  assert.deepEqual(c.position, original)
  obstacle = 1.4
  setup()
  clear(1 / hz)
  assert.ok(c.position.y > original.y)
  obstacle = 0
  setup()
  clear(1 / hz, true)
  assert.deepEqual(c.position, original)
}
console.log(
  'Camera · five obstacles, 20–120 Hz, framing, return to normal and warp reset',
)
// Regression from the steep west-facing approach at Fossil Rock. The
// coarse Rapier hull missed this shale outcrop at the top of the lens.
{
  const { rockAngle } = await import('../src/clearance.js')
  const rocks = [{ x: 352.73, z: 380.73, top: 53.2, radius: 3.17 }]
  const v = new Vector3(359.25, 50.82, 381.35)
  const rise = rockAngle(rocks, v, -0.953, -0.305, 9.4, 0.258)
  assert.ok(rise > 0.15 && rise < 0.45)
  assert.equal(rockAngle(rocks, v, 0.953, 0.305, 9.4, 0.258), 0)
  assert.equal(rockAngle(rocks, v, 0, 1, 9.4, 0.258), 0)
  assert.equal(rockAngle(rocks, v, -0.953, -0.305, 9.4, 0.985), 0)
}
