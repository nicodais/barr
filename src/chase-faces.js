import { FrontSide, Matrix4, Vector3 } from 'three/webgpu'

// For an eye behind a vehicle, group faces by the widest chase-camera
// cone from which they always face away. Keep the original triangles,
// normals and paint. A single prefix of the index buffer handles a draw,
// including when a turn, orbit or a close-up requires the entire mesh.
const rise = 0.36
const minimum = 4
const bands = 16

export function orderFaces(g) {
  const p = g.attributes.position
  const index = g.index.array
  const region = new Uint8Array(index.length / 3)
  const ends = new Uint32Array(bands + 1)
  const a = new Vector3(),
    ab = new Vector3(),
    ac = new Vector3()
  for (let i = 0; i < index.length; i += 3) {
    a.fromBufferAttribute(p, index[i])
    ab.fromBufferAttribute(p, index[i + 1]).sub(a)
    ac.fromBufferAttribute(p, index[i + 2]).sub(a)
    const n = ab.cross(ac)
    // eye = k * (x, rise + y, -1), k >= minimum. A front face
    // requires n . (eye - a) >= 0. Bound it for every k and for
    // |x|, |y| <= slope. Leave grazing faces to the GPU.
    const span = Math.abs(n.x) + Math.abs(n.y)
    const away = n.z - n.y * rise + Math.min(0, n.dot(a) / minimum)
    const margin = away - 0.003 * (span + Math.abs(n.z))
    const band =
      margin <= 0 ? 0 : Math.min(bands, Math.floor((bands * margin) / span))
    region[i / 3] = band
    ends[band] += 3
  }
  if (ends[0] >= index.length * 0.92) return null
  const ordered = new index.constructor(index.length)
  let offset = 0
  for (let i = 0; i <= bands; i++) {
    const size = ends[i]
    ends[i] = offset
    offset += size
  }
  for (let i = 0; i < index.length; i += 3) {
    const bin = region[i / 3],
      j = ends[bin]
    ordered[j] = index[i]
    ordered[j + 1] = index[i + 1]
    ordered[j + 2] = index[i + 2]
    ends[bin] += 3
  }
  index.set(ordered)
  g.index.needsUpdate = true
  return ends
}

export function faceCount(ends, eye) {
  const k = -eye.z
  if (k < minimum) return ends[bands]
  const slope = Math.max(Math.abs(eye.x / k), Math.abs(eye.y / k - rise))
  return ends[Math.min(bands, Math.floor(slope * bands))]
}

export function chaseFaces(view) {
  // Only static, opaque panels and fittings. Wheels can flex in a
  // shader. Instanced, shared and two-sided geometry stays intact.
  const pieces = [],
    seen = new Set(),
    shared = new Set()
  view.root.traverse((o) => {
    if (!o.isMesh) return
    if (seen.has(o.geometry)) shared.add(o.geometry)
    seen.add(o.geometry)
  })
  for (const mesh of view.root.children[0].children[0].children) {
    const g = mesh.geometry,
      m = mesh.material
    if (
      !mesh.isMesh ||
      mesh.isInstancedMesh ||
      mesh.isSkinnedMesh ||
      shared.has(g) ||
      !g.index ||
      g.index.count < 1800 ||
      g.groups.length ||
      g.drawRange.start ||
      Number.isFinite(g.drawRange.count) ||
      mesh.morphTargetInfluences ||
      m.transparent ||
      m.side !== FrontSide ||
      m.displacementMap ||
      m.wireframe
    )
      continue
    const ends = orderFaces(g)
    if (ends) pieces.push({ mesh, g, ends })
  }
  if (!pieces.length) return
  const local = new Vector3(),
    inverse = new Matrix4()
  view.chaseFaces = (camera) => {
    for (const { mesh, g, ends } of pieces) {
      if (
        !camera ||
        mesh.material.side !== FrontSide ||
        mesh.material.positionNode
      ) {
        g.drawRange.count = Infinity
        continue
      }
      inverse.copy(mesh.matrixWorld).invert()
      local.copy(camera.position).applyMatrix4(inverse)
      g.drawRange.count = faceCount(ends, local)
    }
  }
}
