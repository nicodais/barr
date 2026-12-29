import { BufferGeometry, BufferAttribute, Mesh, Vector3 } from 'three/webgpu'

// Each pinnate frond grows opposite pairs of leaflets along a stem. Beyond
// the point where single leaflets alias, use one soft-green diamond along
// the same stem. Its area approximates the aggregate projected leaf area.
const fronds = 8 * 6 * 7 * 4 * 5
function crown(geo, pairs) {
  const { position: p, normal: n, color: c } = geo.attributes
  const vertices = fronds * 4
  const pos = new BufferAttribute(new Float32Array(vertices * 3), 3)
  const normal = new BufferAttribute(new Float32Array(vertices * 3), 3)
  const color = new BufferAttribute(new Float32Array(vertices * 3), 3)
  const indices = new Uint16Array(fronds * 6)
  const mid = Math.floor(pairs / 2) * 12
  const A = new Vector3(),
    B = new Vector3(),
    axis = new Vector3()
  for (let i = 0; i < fronds; i++) {
    const k = i * 12 * pairs,
      f = i * 4
    A.fromBufferAttribute(p, k)
    B.fromBufferAttribute(p, k + 12 * (pairs - 1))
    axis.subVectors(B, A).normalize().multiplyScalar(0.009)
    A.sub(axis)
    B.add(axis)
    pos.setXYZ(f, A.x, A.y, A.z)
    pos.setXYZ(f + 2, B.x, B.y, B.z)
    for (let j = 0; j < 2; j++) {
      const m = k + mid + j * 6
      const h = f + j * 2 + 1
      pos.setXYZ(h, p.getX(m + 2), p.getY(m + 2), p.getZ(m + 2))
      for (let a = h - 1; a <= h; a++) {
        normal.setXYZ(a, n.getX(k + mid), n.getY(k + mid), n.getZ(k + mid))
        color.setXYZ(a, c.getX(m), c.getY(m), c.getZ(m))
      }
    }
    const q = 6 * i
    indices[q] = indices[q + 3] = f
    indices[q + 1] = f + 1
    indices[q + 2] = indices[q + 4] = f + 2
    indices[q + 5] = f + 3
  }
  return new BufferGeometry()
    .setAttribute('position', pos)
    .setAttribute('normal', normal)
    .setAttribute('color', color)
    .setIndex(new BufferAttribute(indices, 1))
}

// The bark is a series of tapered tubes in a stable branch order.
// Reuse actual sampled rings from the baked tree so branch junctions
// and UV seams stay in register with the near model.
function bark(geo) {
  const { position: p, normal: n, uv } = geo.attributes
  const pos = [],
    norm = [],
    tex = [],
    index = []
  let offset = 0
  function tube(large = false) {
    const m = large ? 14 : 5,
      k = large ? 24 : 6
    const rows = large ? 8 : 2,
      count = large ? 7 : 3
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= count; i++) {
        const v = Math.round((j * k) / rows),
          u = Math.round((i * m) / count)
        const a = offset + 6 * (Math.min(v, k - 1) * m + Math.min(u, m - 1))
        const f = a + (j === rows ? (i === count ? 4 : 2) : i === count ? 1 : 0)
        const base = pos.length / 3
        pos.push(p.getX(f), p.getY(f), p.getZ(f))
        norm.push(n.getX(f), n.getY(f), n.getZ(f))
        tex.push(uv.getX(f), uv.getY(f))
        if (i < count && j < rows)
          index.push(
            base,
            base + 1,
            base + count + 1,
            base + 1,
            base + count + 2,
            base + count + 1,
          )
      }
    offset += 6 * m * k
  }
  tube(true)
  for (let i = 0; i < 7; i++) tube()
  for (let i = 0; i < 8; i++) {
    tube(true)
    for (let j = 0; j < 6 * 8; j++) tube()
  }
  return new BufferGeometry()
    .setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
    .setAttribute('normal', new BufferAttribute(new Float32Array(norm), 3))
    .setAttribute('uv', new BufferAttribute(new Float32Array(tex), 2))
    .setIndex(index)
}
export function distantGhaf(group, location) {
  const [wood, leaves] = group.children
  if (!wood || !leaves || group.children.length !== 2) return
  const branches = wood.geometry,
    blades = leaves.geometry
  const pairs = blades.attributes.position.count / (fronds * 12)
  // Preserve the full model if the source generator ever changes topology.
  if (
    branches.index ||
    blades.index ||
    !branches.attributes.uv ||
    branches.attributes.position.count !== 3 * (9 * 672 + 391 * 60) ||
    (pairs !== 11 && pairs !== 6)
  )
    return
  const trunk = new Mesh(bark(branches), wood.material)
  const foliage = new Mesh(crown(blades, pairs), leaves.material)
  trunk.name = 'Distant ghaf branches'
  foliage.name = 'Distant ghaf canopy'
  for (const mesh of [trunk, foliage]) {
    mesh.visible = false
    mesh.castShadow = mesh.receiveShadow = true
    mesh.geometry.computeBoundingSphere()
  }
  group.chooseDetail = (eye) => {
    const dx = eye.x - location.x,
      dz = eye.z - location.z
    const away = dx * dx + dz * dz > (trunk.visible ? 49 * 49 : 61 * 61)
    if (away === trunk.visible) return
    wood.visible = leaves.visible = !away
    trunk.visible = foliage.visible = away
  }
  return [trunk, foliage]
}
