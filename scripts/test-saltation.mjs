import assert from 'node:assert/strict'
import { Scene, Color } from 'three/webgpu'
import { saltation } from '../src/saltation.js'
const size = 193
const bed = {
  cx: 0,
  cz: 0,
  time: 0,
  uniforms: { uContactSize: { value: size } },
  pixels: new Uint8Array(size * size * 4).fill(128),
  patchY: new Float32Array(625),
}
const g = {
  vehicle: { tuning: { gravity: 9.81 } },
  rig: { scene: new Scene() },
  terrain: { surface: bed },
  sunDir: { x: 0, y: 0.51, z: 0.86 },
  airborneColor: new Color(0xcc9933),
}
const row = {
  head: false,
  x: 0,
  y: -0.03,
  z: 0,
  fx: 0,
  fz: 1,
  nx: 0,
  ny: 1,
  nz: 0,
}
const w = {
  flow: 1,
  press: 1,
  side: 9,
  forward: 21,
  cut: 0.099,
  bank: 1,
  shear: 1,
}
for (const mobile of [true, false]) {
  const { mesh, clear, launch, update } = saltation(g, mobile)
  const geo = mesh.geometry,
    a = geo.attributes.position.array,
    b = geo.attributes.color.array
  assert.equal(geo.index.count, (mobile ? 144 : 288) * 18)
  for (const fps of [20, 30, 60, 120]) {
    const tick = () => {
      bed.time += 1 / fps
      update(0.85)
    }
    clear()
    for (let i = 0; i < fps; i++) {
      for (let j = 0; j < 4; j++) launch(j, row, w, false, 21 / fps, 1 / fps, 0)
      tick()
      assert.ok(mesh.visible && geo.drawRange.count <= geo.index.count)
      assert.equal(geo.attributes.position.array, a)
      assert.equal(geo.attributes.color.array, b)
      // Even if a hidden draw never consumed its previous range there
      // should only be one upload per stream, ending at the last clod.
      for (const attr of [geo.attributes.position, geo.attributes.color]) {
        assert.deepEqual(attr.updateRanges, [
          { start: 0, count: (geo.drawRange.count / 18) * 5 * attr.itemSize },
        ])
      }
    }
    assert.ok(a.every(Number.isFinite) && b.every(Number.isFinite))
    for (let i = 0; i < fps; i++) tick()
    assert.equal(mesh.visible, false)
    launch(2, { ...row, head: true }, { ...w, press: 0 }, false, 1, 0.05, 1)
    tick()
    assert.equal(geo.drawRange.count, 0)
    launch(2, { ...row, head: true }, w, false, 1, 0.05, 0)
    tick()
    assert.ok(mesh.visible)
    for (let i = 0; i < geo.drawRange.count / 18; i++) assert.ok(a[15 * i] > 0)
    // A teleport disarms all existing parcels.
    bed.cx = 50
    tick()
    assert.ok(!mesh.visible)
    bed.cx = 0
    clear()
    launch(
      2,
      { ...row, head: true },
      { ...w, shear: -1, side: -9 },
      false,
      1,
      0.05,
      0,
    )
    tick()
    for (let i = 0; i < geo.drawRange.count / 18; i++) assert.ok(a[15 * i] < 0)
  }
}
console.log(
  'Skipping sand · both sides, 20–120 Hz, fixed allocation, contact, settling and teleports',
)
