import assert from 'node:assert/strict'
import { Group, PerspectiveCamera, Quaternion, Vector3 } from 'three/webgpu'
import { towCamera, towDuration } from '../src/tow.js'

assert.equal(towDuration, 5000)
const up = new Vector3(0, 1, 0)
let views = 0
for (const body of ['moto', 'pickup', 'wagon', 'buggy'])
  for (const aspect of [0.46, 2.25]) {
    const camera = new PerspectiveCamera(62, aspect, 0.1, 2000)
    const root = new Group()
    const renderPos = new Vector3(-32, 11, 25)
    const renderQuat = new Quaternion().setFromAxisAngle(
      new Vector3(0, 0, 1),
      Math.PI,
    )
    const g = {
      view: { root },
      vehicle: { lastUprightYaw: 0.5 },
      settings: { vehicle: { body } },
      chase: { camera, lookAt: renderPos.clone(), reducedMotion: false },
      renderPos,
      renderQuat,
    }
    let slope
    const ground = (x, z) => 10 + slope * (x + 32) + 0.1 * (z - 25)
    const animate = towCamera(g, ground)
    function setPose() {
      root.visible = false
      root.position.copy(renderPos)
      root.quaternion.copy(renderQuat)
      camera.position.copy(renderPos).add(new Vector3(0, 3, -9))
      camera.lookAt(renderPos)
    }
    const pos = renderPos.clone(),
      rot = renderQuat.clone()
    // Reuse the same rig across several tows including a complete rollover.
    for (slope of [-0.5, 0, 0.43]) {
      setPose()
      const behind = camera.position.clone()
      for (const t of [0, 0.05, 0.25, 0.55, 0.915, 0.99]) {
        setPose()
        animate(t)
        assert(root.visible)
        assert(renderPos.equals(pos) && renderQuat.equals(rot))
        assert(camera.position.y > ground(camera.position.x, camera.position.z))
        camera.updateMatrixWorld()
        const ndc = root.position.clone().project(camera)
        assert(Math.abs(ndc.x) < 0.25 && Math.abs(ndc.y) < 0.6)
        if (t === 0.55) assert(camera.position.distanceTo(behind) > 5)
        if (t > 0.9) {
          const normal = new Vector3(-slope, 1, -0.1).normalize()
          assert(
            up.clone().applyQuaternion(root.quaternion).dot(normal) > 0.999,
          )
          assert(root.position.y > 10 && root.position.y < 11.2)
        }
        views++
      }
    }
    setPose()
    g.chase.reducedMotion = true
    camera.updateMatrixWorld()
    const pose = camera.matrixWorld.clone()
    animate(0.5)
    camera.updateMatrixWorld()
    assert(root.visible && camera.matrixWorld.equals(pose))
    assert(root.position.equals(pos) && root.quaternion.equals(rot))
  }
console.log(
  'Tow camera ·',
  views,
  'poses, upright landing, physics isolation and reduced motion',
)

// Recoveries may be interrupted by pauses, slow frames or an event ending.
import { approach, heights, pigments, towTiles } from '../src/approach.js'
{
  const ground = (x, z) => 0.034 * x - 0.013 * z + Math.sin(x + z)
  const t = { chunks: new Map() }
  const target = { x: -465, z: 345 }
  const clock = { now: () => 0 }
  const existing = { cx: -4, cz: 2 }
  heights(existing, ground, 25)
  t.chunks.set('-4,2', existing)
  t.towTiles = towTiles(t, target)
  assert.equal(t.towTiles.chunks.size, 9)
  assert.equal(t.towTiles.chunks.get('-4,2'), existing)
  const paint = (out, i, x, z) => {
    out[i * 3] = x
    out[i * 3 + 1] = z
    out.fines[i * 2] = (x + z) & 255
  }
  let work = 0,
    worst = 0
  for (let i = 0; i < 149; i++) {
    const before = work
    approach(
      t,
      0,
      0,
      (x, z) => {
        work++
        return ground(x, z)
      },
      (...args) => {
        work++
        paint(...args)
      },
      clock,
    )
    worst = Math.max(worst, work - before)
  }
  assert.equal(t.chunks.size, 1)
  assert.equal(worst, 650)
  assert.equal(work, 13 * 65 * 65 - 25 * 65)
  assert.equal(t.towTiles.close.length, 4)
  for (const { cx, cz, tint } of t.towTiles.close)
    assert.deepEqual(tint, pigments({ cx, cz }, paint))
  for (const part of t.towTiles.chunks.values()) {
    const { cx, cz } = part
    assert.deepEqual(part.heights, heights({ cx, cz }, ground))
    const short = { cx, cz }
    heights(short, ground, 2)
    assert.deepEqual(heights(short, ground), part.heights)
  }
  t.chunks = t.towTiles.chunks
  assert.equal(towTiles(t, target), null)
  console.log(
    'Tow terrain · full and partial 3x3 returns match, peak',
    worst,
    'samples per frame',
  )
}
