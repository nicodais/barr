import { BufferAttribute } from 'three/webgpu'
// Re-index baked triangle soup before the first upload. A typed hash table
// avoids creating strings and per-vertex JS objects for large landmarks.
export function compact(geo, spacing = 0, indexed = false) {
  const p = geo.attributes.position
  if (
    !p ||
    p.count < 90 ||
    (!spacing && geo.index && !indexed) ||
    (spacing && geo.groups.length) ||
    Object.keys(geo.morphAttributes).length
  )
    return
  const attrs = Object.values(geo.attributes)
  if (attrs.some((a) => a.isInterleavedBufferAttribute || a.count !== p.count))
    return
  const old = geo.index?.array
  const count = p.count,
    mask = 2 ** Math.ceil(Math.log2(count * 1.5)) - 1
  const table = new Uint32Array(mask + 1),
    reps = new Uint32Array(count),
    remap = new Uint32Array(count)
  const grid = spacing ? 1 / spacing : 0
  const equal = (a, b) => {
    if (grid)
      return (
        Math.round(p.getX(a) * grid) === Math.round(p.getX(b) * grid) &&
        Math.round(p.getY(a) * grid) === Math.round(p.getY(b) * grid) &&
        Math.round(p.getZ(a) * grid) === Math.round(p.getZ(b) * grid)
      )
    for (let j = 0; j < attrs.length; j++) {
      const attr = attrs[j],
        size = attr.itemSize
      for (let k = 0; k < size; k++)
        if (attr.array[a * size + k] !== attr.array[b * size + k]) return false
    }
    return true
  }
  const scale = grid || 2048
  let used = 0
  for (let i = 0; i < count; i++) {
    const x = Math.round(p.getX(i) * scale),
      y = Math.round(p.getY(i) * scale),
      z = Math.round(p.getZ(i) * scale)
    let h =
      Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)
    let slot = (h ^ (h >>> 16)) & mask
    while (table[slot] && !equal(reps[table[slot] - 1], i))
      slot = (slot + 1) & mask
    if (!table[slot]) {
      reps[used] = i
      table[slot] = ++used
    }
    remap[i] = table[slot] - 1
  }
  if (used > count * 0.91) return
  const Index = used < 65535 ? Uint16Array : Uint32Array
  const faces = new Index(old ? old.length : count)
  let size = 0
  for (let i = 0; i < faces.length; i += 3) {
    const a = remap[old ? old[i] : i],
      b = remap[old ? old[i + 1] : i + 1],
      c = remap[old ? old[i + 2] : i + 2]
    if (grid && (a === b || a === c || b === c)) continue
    faces[size++] = a
    faces[size++] = b
    faces[size++] = c
  }
  if (!size) return
  for (const attr of attrs) {
    const stride = attr.itemSize,
      source = attr.array
    const packed = new source.constructor(used * stride)
    for (let i = 0; i < used; i++) {
      let a = reps[i] * stride
      for (let k = 0; k < stride; k++) packed[i * stride + k] = source[a + k]
    }
    attr.array = packed
    attr.count = used
    attr.needsUpdate = true
  }
  geo.setIndex(
    new BufferAttribute(
      size === faces.length ? faces : faces.slice(0, size),
      1,
    ),
  )
  geo.computeBoundingSphere()
}

// Both traffic fleets use identical bodies and suspension. Copy the small
// finished geometry so the two groups still own and dispose their resources
// independently. The wagon swaps its steel wheel set for the alloy version.
export function dayRig(night, palette, alloy) {
  palette.rim.vertexColors = true
  return {
    rideHeight: night.view.rideHeight,
    palette,
    alloy,
    copyParts(add) {
      for (const { mesh, slot, wheel, base } of night.batches) {
        let geometry = mesh.geometry
        if (alloy && wheel >= 0) {
          geometry = slot === 'rim' ? alloy.rim : alloy.tyre
          // Match the rig's wheel-local bake, including normal normalization.
          if (wheel === 0) {
            geometry.deleteAttribute('uv')
            geometry.applyMatrix4(base.clone().identity())
          }
        } else if (wheel <= 0) geometry = geometry.clone()
        add(geometry, palette[slot], wheel, base.clone())
      }
    },
  }
}

export function traffic(view, batches, phone) {
  const slots = new Map(
    Object.entries(view.palette).map(([key, mat]) => [mat, key]),
  )
  const owned = new Set()
  const wheels = new Map()
  for (const batch of batches) {
    const { mesh, wheel } = batch
    const mat = mesh.material
    batch.slot = slots.get(mat)
    // All four corners use the same immutable buffers. Keep independent
    // instancing, spin and contact transforms on their respective meshes.
    if (wheel > 0) {
      mesh.geometry = wheels.get(mat)
      continue
    }
    owned.add(mat)
    owned.add(mesh.geometry)
    if (wheel === 0) wheels.set(mat, mesh.geometry)
    if (!view.copyParts || (view.alloy && wheel === 0))
      compact(mesh.geometry, phone ? (wheel < 0 ? 0.035 : 0.044) : 0.016)
  }
  // All transforms were baked into the instances. Keeping the donor rig
  // would retain the entire original vertex set a second time.
  return {
    rideHeight: view.rideHeight,
    dispose() {
      for (const resource of owned) resource.dispose()
    },
  }
}
