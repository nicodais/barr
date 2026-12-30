import { Box3, Vector3, Matrix4, Frustum, DynamicDrawUsage } from 'three/webgpu'
import { behindDune } from './dune-sight.js'

// The mountains and the outer sand sea are thin belts. A diagonal
// cone around the centre of the screen encloses the whole horizon
// whenever a car noses down a steep face. Instead test the actual
// indexed geometry against all four sides of the banked view.
export function skyline(geo, columns, bands) {
  const original = geo.index.array
  const stride = original.length / (columns * bands)
  const sectors = 36
  const slices = Math.min(3, bands)
  const count = sectors * slices
  const boxes = Array.from({ length: count }, () => new Box3())
  const visible = new Uint8Array(count)
  const xyz = geo.attributes.position
  const corner = new Vector3()
  // Store the adjoining rows of a sector contiguously. The opaque sand
  // needs depth order only within a sector. For the mountains each slice
  // is one whole layer, preserving the far-to-near painter's order.
  const packed = new original.constructor(original.length)
  const runs = []
  let cursor = 0
  for (let layer = 0; layer < slices; layer++) {
    const firstRow = Math.ceil((layer * bands) / slices)
    const stopRow = Math.ceil(((layer + 1) * bands) / slices)
    for (let sector = 0; sector < sectors; sector++) {
      const left = Math.floor((sector * columns) / sectors) * stride
      const right = Math.floor(((sector + 1) * columns) / sectors) * stride
      const box = boxes[runs.length]
      const start = cursor
      for (let row = firstRow; row < stopRow; row++) {
        const base = row * columns * stride
        for (let k = base + left; k < base + right; k++) {
          const index = original[k]
          packed[cursor++] = index
          box.expandByPoint(corner.fromBufferAttribute(xyz, index))
        }
      }
      runs.push(packed.subarray(start, cursor))
    }
  }
  for (const box of boxes) box.expandByScalar(2)
  const pv = new Matrix4(),
    prev = new Matrix4(),
    volume = new Frustum(),
    half = new Vector3()
  let first = true,
    checkedTerrain = false
  geo.index.setUsage(DynamicDrawUsage)
  geo.userData.skyline = (mesh, camera, terrain) => {
    mesh.updateWorldMatrix(true, false)
    pv.multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld)
    pv.premultiply(camera.projectionMatrix)
    // A near tile may stream in or out under a stationary camera.
    if (!first && !checkedTerrain && !terrain?.chunks && pv.equals(prev)) return
    checkedTerrain = !!terrain?.chunks
    prev.copy(pv)
    volume.setFromProjectionMatrix(pv, camera.coordinateSystem)
    // Sky materials can place distant vertices at the far depth plane.
    // Reject only against the side planes common to both graphics APIs.
    for (let i = 4; i < 6; i++) {
      volume.planes[i].normal.set(0, 0, 0)
      volume.planes[i].constant = 1
    }
    let update = first
    first = false
    const m = mesh.matrixWorld.elements
    for (let k = 0; k < count; k++) {
      const box = boxes[k]
      let state = volume.intersectsBox(box) ? 1 : 0
      if (state && checkedTerrain) {
        // Transform the centre and project the three half-axes onto
        // world space. This gives the same bounds as eight corner tests.
        box.getCenter(corner)
        half.subVectors(box.max, corner)
        corner.applyMatrix4(mesh.matrixWorld)
        corner.y +=
          Math.abs(m[1]) * half.x +
          Math.abs(m[5]) * half.y +
          Math.abs(m[9]) * half.z
        const span = Math.max(
          Math.abs(m[0]) * half.x +
            Math.abs(m[4]) * half.y +
            Math.abs(m[8]) * half.z,
          Math.abs(m[2]) * half.x +
            Math.abs(m[6]) * half.y +
            Math.abs(m[10]) * half.z,
        )
        if (behindDune(terrain, camera.position, corner, span, true)) state = 0
      }
      if (visible[k] !== state) {
        visible[k] = state
        update = true
      }
    }
    if (!update) return
    const output = geo.index.array
    let n = 0
    for (let i = 0; i < runs.length; i++) {
      if (visible[i]) {
        output.set(runs[i], n)
        n += runs[i].length
      }
    }
    // Keep a valid nonempty draw range on older mobile renderers when
    // the camera looks straight at the ground. This quad is off screen.
    if (n === 0) n = 6
    geo.setDrawRange(0, n)
    geo.index.clearUpdateRanges()
    geo.index.addUpdateRange(0, n)
    geo.index.needsUpdate = true
  }
}
