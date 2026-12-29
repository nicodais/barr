import { InstancedMesh, DynamicDrawUsage } from 'three/webgpu'

// A single close stone used to promote the entire terrain scatter batch to
// full resolution. Partition its visible transforms into two fixed pools.
// The simulation still owns the full, unfiltered set, in insertion order.
export function stonePool(mesh) {
  const geometry = mesh.distantRock,
    source = mesh.instanceMatrix
  if (
    !geometry ||
    mesh.instanceColor ||
    !source ||
    !mesh.geometry.boundingSphere
  )
    return null
  const far = new InstancedMesh(geometry, mesh.material, source.count)
  far.name = mesh.name + ' · distant'
  far.frustumCulled = false
  far.visible = false
  far.count = 0
  far.receiveShadow = mesh.receiveShadow
  far.instanceMatrix.setUsage(DynamicDrawUsage)
  const width = mesh.geometry.boundingSphere.radius * 2
  const previous = new Uint8Array(source.count)
  const matrix = far.instanceMatrix
  mesh.geometry.addEventListener('dispose', () => {
    far.removeFromParent()
    far.dispose()
    geometry.dispose()
  })
  return {
    far,
    begin() {
      far.count = 0
    },
    select(i, d2, scale, focal) {
      const widthPx = width * focal
      const threshold = previous[i] ? 19 : 15
      const small =
        d2 > 14 * 14 && widthPx * widthPx * scale < d2 * threshold * threshold
      previous[i] = small ? 1 : 0
      if (!small) return false
      const from = i * 16,
        to = far.count++ * 16
      for (let j = 0; j < 16; j++) matrix.array[to + j] = source.array[from + j]
      return true
    },
    submit() {
      far.visible = mesh.visible && far.count > 0
      if (far.visible) uploadPrefix(matrix, far.count)
    },
    restore() {
      far.visible = false
      far.count = 0
    },
  }
}

// Upload the visible range only. A hidden or offscreen mesh may not
// consume the previous dirty ranges, so a new range replaces the old one.
export function uploadPrefix(attr, count) {
  if (!count) return
  attr.clearUpdateRanges()
  attr.addUpdateRange(0, count * attr.itemSize)
  attr.needsUpdate = true
}
