import {
  BufferAttribute,
  BufferGeometry,
  Group,
  Matrix3,
  Mesh,
  StaticDrawUsage,
  Vector3,
} from 'three/webgpu'

const weathered = new Set(['stone', 'plain', 'wood', 'cloth', 'metal'])
export const surfaceType = (mat) =>
  mat.customProgramCacheKey().split('-').at(-1)
export const hasWeathering = (mat) => weathered.has(surfaceType(mat))

// Batch a landmark's world-space meshes directly into their final buffers.
// The old bake cloned and expanded every triangle, filled blank UVs and
// merged that entire working set again. The Ghaf LOD sampler alone needs
// expanded faces in the original generator's order.
export function batchLandmark(source, id) {
  source.updateMatrixWorld(true)
  const batches = new Map()
  source.traverse((o) => {
    if (!o.isMesh) return
    const bucket = batches.get(o.material)
    if (bucket) bucket.push(o)
    else batches.set(o.material, [o])
  })
  const root = new Group(),
    v = new Vector3(),
    normalMatrix = new Matrix3()
  for (const [material, parts] of batches) {
    const tree = id === 'ghaf'
    const indexed = !tree && parts.some((o) => o.geometry.index)
    let count = 0,
      length = 0
    for (const { geometry: g } of parts) {
      const size = g.index?.count ?? g.attributes.position.count
      length += size
      count += indexed ? g.attributes.position.count : size
    }
    const geom = new BufferGeometry()
    const allocate = (name, n) => {
      const attr = new BufferAttribute(new Float32Array(count * n), n)
      geom.setAttribute(name, attr)
      return attr
    }
    const p = allocate('position', 3),
      n = allocate('normal', 3)
    const coloured = material.vertexColors || hasWeathering(material)
    const color = coloured ? allocate('color', 3) : null
    const textured = Object.values(material).some((value) => value?.isTexture)
    const uv =
      textured || (tree && parts.some((o) => o.geometry.attributes.uv))
        ? allocate('uv', 2)
        : null
    const idx = indexed
      ? new (count < 65535 ? Uint16Array : Uint32Array)(length)
      : null
    let offset = 0,
      face = 0
    for (const { geometry: g, matrixWorld: matrix } of parts) {
      if (!g.attributes.normal) g.computeVertexNormals()
      const a = g.attributes
      const total = g.index?.count ?? a.position.count
      if (indexed) {
        for (let i = 0; i < total; i++)
          idx[face++] = offset + (g.index ? g.index.getX(i) : i)
      }
      normalMatrix.getNormalMatrix(matrix)
      const vertices = indexed ? a.position.count : total
      for (let i = 0; i < vertices; i++) {
        const k = !indexed && g.index ? g.index.getX(i) : i
        v.fromBufferAttribute(a.position, k).applyMatrix4(matrix)
        p.setXYZ(offset, v.x, v.y, v.z)
        v.fromBufferAttribute(a.normal, k).applyNormalMatrix(normalMatrix)
        n.setXYZ(offset, v.x, v.y, v.z)
        if (uv && a.uv) uv.setXY(offset, a.uv.getX(k), a.uv.getY(k))
        if (color) {
          if (a.color)
            color.setXYZ(
              offset,
              a.color.getX(k),
              a.color.getY(k),
              a.color.getZ(k),
            )
          else color.setXYZ(offset, 1, 1, 1)
        }
        offset++
      }
    }
    if (idx) geom.setIndex(new BufferAttribute(idx, 1))
    geom.computeBoundingSphere()
    const mesh = new Mesh(geom, material)
    mesh.castShadow = mesh.receiveShadow = true
    root.add(mesh)
  }
  return root
}

// A region mixes meshes from the pinned WebGL runtime and the newer
// scenery builders. Both expose the Three flags, but their constructors
// differ. Discovery copies also share geometry and material identities.
export function disposeRegion(game, populate) {
  game.releasePool?.()
  const root = game.worldProps
  const owned = new Set()
  root.traverse((mesh) => {
    if (!mesh.isMesh) return
    if (mesh.isInstancedMesh) owned.add(mesh)
    owned.add(mesh.geometry)
    if (Array.isArray(mesh.material)) {
      for (const material of mesh.material) owned.add(material)
    } else owned.add(mesh.material)
  })
  // Leaf and cloth maps are shared across areas. Materials with a private
  // atlas manage its last user in their own dispose listener.
  // Give the next region a chance to reuse linked WebGL programs before
  // Three drops their last material reference. Retire all buffers first.
  const retiring = []
  for (const resource of owned) {
    if (resource.isMaterial && game.linkRegion && populate)
      retiring.push(resource)
    else resource.dispose()
  }
  owned.clear()
  root.clear()
  if (!populate) return
  try {
    populate()
    game.linkRegion?.()
  } finally {
    for (const material of retiring) material.dispose()
  }
}

// Four-component normalized attributes are natively aligned on WebGPU
// and WebGL 2. Keep 32-bit positions and out-of-gamut lighting intact.
export function packSurface(geo) {
  // Keep the same layout on small and large sections. Switching RGB to
  // RGBA partway through a site otherwise creates new shader variants.
  const { normal, color } = geo.attributes
  if (
    normal?.itemSize === 3 &&
    normal.usage === StaticDrawUsage &&
    normal.array instanceof Float32Array
  ) {
    const data = new Int16Array(normal.count * 4)
    for (let i = 0, j = 0; i < normal.array.length; i += 3, j += 4) {
      data[j] = Math.round(32767 * normal.array[i])
      data[j + 1] = Math.round(32767 * normal.array[i + 1])
      data[j + 2] = Math.round(32767 * normal.array[i + 2])
    }
    geo.setAttribute('normal', new BufferAttribute(data, 4, true))
  }
  if (
    color?.itemSize === 3 &&
    color.array instanceof Float32Array &&
    color.array.every((v) => v >= 0 && v <= 1)
  ) {
    const data = new Uint16Array(color.count * 4)
    for (let i = 0, j = 0; i < color.array.length; i += 3, j += 4) {
      data[j] = Math.round(65535 * color.array[i])
      data[j + 1] = Math.round(65535 * color.array[i + 1])
      data[j + 2] = Math.round(65535 * color.array[i + 2])
      data[j + 3] = 65535
    }
    geo.setAttribute('color', new BufferAttribute(data, 4, true))
  }
}
