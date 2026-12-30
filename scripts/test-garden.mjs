import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import { seesWater } from '../src/oasis.js'
import { hash } from '../src/expedition-art-mesh.js'
import {
  basinX,
  basinZ,
  inletX,
  channelStart,
  channelEnd,
  halfWidth,
  radius,
  irrigated,
} from '../src/garden-layout.js'

// In particular, keep the reflection when the inlet is in the lower
// corner of a rolled portrait camera and the cistern is behind the car.
const c = new T.PerspectiveCamera(56, 1, 0.06, 1200)
const matrix = new T.Matrix4(),
  volume = new T.Frustum()
const center = new T.Vector3(190 + basinX, 35.142, -580 + basinZ)
const samples = [center]
for (let i = 0; i < 48; i++) {
  const a = (i * Math.PI) / 24
  for (const r of [0.5, 1])
    samples.push(
      center
        .clone()
        .add(
          new T.Vector3(Math.sin(a) * radius * r, 0, Math.cos(a) * radius * r),
        ),
    )
}
for (let i = 0; i <= 20; i++)
  for (const side of [-1, 0, 1])
    samples.push(
      new T.Vector3(
        190 + inletX + side * halfWidth,
        center.y,
        -580 + channelStart + ((channelEnd - channelStart) * i) / 20,
      ),
    )
for (const p of samples) assert(irrigated(center, p.x, p.z))
assert(!irrigated(center, center.x + 4, center.z - 2))
assert(!irrigated(center, center.x, center.z + 8))
let visible = 0,
  rejected = 0,
  onlyChannel = 0
for (const system of [T.WebGLCoordinateSystem, T.WebGPUCoordinateSystem]) {
  c.coordinateSystem = system
  for (const aspect of [0.46, 0.74, 1.2, 2.21])
    for (let i = 0; i < 400; i++) {
      const yaw = hash(i) * Math.PI * 2
      const r = 0.5 + hash(i + 7) * 48
      c.position.set(
        center.x + Math.sin(yaw) * r,
        center.y + 0.4 + hash(2 * i) * 5,
        center.z + Math.cos(yaw) * r,
      )
      c.fov = 33 + hash(i + 24) * 48
      c.aspect = aspect
      c.lookAt(center)
      c.rotateY((hash(i + 176) - 0.5) * 3.2)
      c.rotateX((hash(i + 790) - 0.5) * 1.7)
      c.rotateZ((hash(i + 89) - 0.5) * 1.6)
      c.updateProjectionMatrix()
      c.updateMatrixWorld()
      volume.setFromProjectionMatrix(
        matrix.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse),
        system,
      )
      const seen = seesWater(volume, center)
      const first = samples.findIndex((p) => volume.containsPoint(p))
      if (first >= 0) {
        assert(seen, 'Visible irrigation water lost its reflection')
        visible++
        if (first >= 97) onlyChannel++
      }
      if (!seen) rejected++
    }
}
assert(visible > 500 && rejected > 800 && onlyChannel > 10)
console.log('Orchard water in 3200 camera poses', {
  visible,
  rejected,
  onlyChannel,
})
