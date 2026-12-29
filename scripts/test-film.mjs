import { footing } from '../src/footing.js'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3, Euler } from 'three/webgpu'
import { pose, History } from '../src/recorder.js'
import { cameraRig } from '../src/replay-stage.js'
import { directClip } from '../src/replay-director.js'

const aspects = [0.422, 0.492, 0.75, 1, 1.34, 1.78, 2.2, 2.89]
const bodies = ['wagon', 'moto', 'buggy', 'pickup']
const c = new PerspectiveCamera(55, 1, 0.2, 2300)
const current = pose(),
  g = { settings: { vehicle: {} }, chase: {}, terrain: { chunks: new Map() } }
const h = new History()
const euler = new Euler(0, 0, 0, 'YXZ')
let bad = 0,
  poses = 0,
  samples = 0,
  maxX = 0,
  maxY = 0,
  cuts = 0,
  occlusions = 0,
  record = ''
const local = new Vector3()
for (let k = 0; k < 8; k++) {
  const slope = k === 1 ? 0.68 : k === 2 ? -0.63 : 0
  const ride = (z) =>
    k === 3
      ? 6 * Math.cos(z / 14)
      : k === 4
        ? -0.27 * z
        : k === 7
          ? 4 * Math.sin(z / 8)
          : 0
  const height = (g.groundAt = (x, z) => slope * x + ride(z))
  const speed = k === 6 ? 43 : k === 0 ? 18 : 25
  h.count = 241
  for (let i = 0; i < h.count; i++) {
    const f = h.frame(i),
      t = (f.time = i / 30)
    const s = t - 4
    const z = s * speed,
      x = 3.7 * Math.cos(0.95 * s)
    const slip = 0.66 * Math.exp(-s * s * 2.85)
    const yaw = Math.atan2(-3.515 * Math.sin(0.95 * s), speed) + slip
    const pitch = Math.atan((ride(z - 1) - ride(z + 1)) * 0.5)
    const roll = Math.atan(slope)
    const air = k === 5 && Math.abs(s) < 0.89
    f.position.set(x, height(x, z) + 1.13 + (air ? 3.96 - 5 * s * s : 0), z)
    f.rotation.setFromEuler(euler.set(pitch, yaw, roll))
    Object.assign(f.telemetry, {
      speed,
      speedKph: speed * 3.6,
      slipAngle: slip,
      airborne: air,
      landingImpact: 0,
      verticalSpeed: air ? -10 * s : 0,
    })
    for (const w of f.wheels) {
      w.press = 1
      w.bank = slip
    }
  }
  const norm = new Vector3()
  const take = directClip(h, (x, z) => footing(g, x, z, norm))
  if (!take) continue
  assert(take.from < 4 && take.to > 4)
  cuts++
  for (const body of bodies) {
    const scale = body === 'moto' ? 0.65 : body === 'buggy' ? 0.81 : 1
    g.settings.vehicle.body = body
    const compose = cameraRig(g, h, current)
    for (const aspect of aspects) {
      c.aspect = aspect
      const inspect = (time) => {
        h.sample(time, current)
        compose(c, 4)
        const p = current.position
        if (time >= take.from && time < take.to)
          assert(c.position.distanceTo(take.eye) < 1e-4)
        if (c.position.y < height(c.position.x, c.position.z) + 0.08)
          occlusions++
        for (const x of [-1, 1])
          for (const y of [-0.69, 0.96])
            for (const z of [-2.34, 2.34]) {
              local
                .set(x * scale, y * scale, z * scale)
                .applyQuaternion(current.rotation)
                .add(p)
                .project(c)
              if (Math.abs(local.x) > maxX || Math.abs(local.y) > maxY)
                record = [k, body, aspect, time, local.x, local.y]
              maxX = Math.max(maxX, Math.abs(local.x))
              maxY = Math.max(maxY, Math.abs(local.y))
              if (
                Math.max(Math.abs(local.x), Math.abs(local.y)) >= 0.985 ||
                !(local.z < 1 && local.z > 0)
              )
                bad++
              samples++
            }
        poses++
      }
      inspect(3.96)
      const shot = c.matrixWorld.clone()
      for (let j = 0; j < 73; j++) inspect((j * 8) / 72)
      inspect(3.96)
      assert.deepEqual(shot.elements, c.matrixWorld.elements)
    }
  }
}
console.log('Film view', {
  cuts,
  poses,
  samples,
  maxX,
  maxY,
  bad,
  occlusions,
  record,
})
assert.ok(cuts >= 6)
assert.equal(occlusions, 0)
assert.equal(bad, 0)
h.count = 12
assert.equal(directClip(h, g.groundAt), null)
