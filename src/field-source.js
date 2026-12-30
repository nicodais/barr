import * as T from 'three/webgpu'

export const sourceMeshes = [
  'crag',
  'bluff',
  'shale',
  'scree',
  'thorn',
  'brush',
  'shale-far',
  'scree-far',
]

export function unpackField(key, data) {
  const v = new DataView(data)
  const count = v.getUint32(0, true),
    indices = v.getUint32(4, true)
  if (8 + count * 14 + indices * 2 !== data.byteLength)
    throw Error('Invalid landscape asset ' + key)
  const g = new T.BufferGeometry()
  const xyz = new Float32Array(3 * count)
  // Keep the exact source order and spacing for Rapier's sparse hulls
  // and the camera envelope. Only loose gravel still uses scan UVs.
  g.setAttribute('position', new T.BufferAttribute(xyz, 3))
  for (let i = 0; i < count; i++)
    for (let j = 0; j < 3; j++)
      xyz[i * 3 + j] = v.getInt16(8 + i * 14 + j * 2, true) / 32000
  if (key === 'crag' || key === 'bluff') return g
  const normal = new Float32Array(3 * count),
    uv = new Float32Array(2 * count)
  for (let i = 0; i < count; i++) {
    let b = 8 + i * 14
    for (let j = 0; j < 3; j++) {
      normal[i * 3 + j] = v.getInt8(b + 6 + j) / 127
    }
    uv[i * 2] = v.getInt16(b + 10, true) / 16384
    uv[i * 2 + 1] = v.getInt16(b + 12, true) / 16384
  }
  g.setIndex(
    new T.BufferAttribute(new Uint16Array(data, 8 + count * 14, indices), 1),
  )
  for (const [name, a, d] of [
    ['normal', normal, 3],
    ['uv', uv, 2],
  ])
    g.setAttribute(name, new T.BufferAttribute(a, d))
  g.computeBoundingSphere()
  return g
}
