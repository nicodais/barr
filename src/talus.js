import { BufferAttribute, BufferGeometry } from 'three/webgpu'

// Near and distance meshes, in scripts/talus.py order. Positions stay
// float for bounds. Normals and baked cavity light use four-byte formats
// supported by both WebGL and WebGPU. Strata come from world coordinates.
export function readTalus(data) {
  const view = new DataView(data)
  let offset = 0
  function read() {
    const n = view.getUint16(offset, true),
      length = view.getUint16(offset + 2, true)
    offset += 4
    if (
      !n ||
      !length ||
      length % 3 ||
      offset + n * 10 + length * 2 > data.byteLength
    )
      throw Error('Invalid sandstone mesh')
    const position = new Float32Array(n * 3),
      normal = new Int8Array(n * 4),
      color = new Uint8Array(n * 4)
    for (let i = 0; i < n; i++, offset += 10) {
      const gain = view.getUint8(offset + 9)
      for (let j = 0; j < 3; j++) {
        position[i * 3 + j] = view.getInt16(offset + j * 2, true) / 32000
        normal[i * 4 + j] = view.getInt8(offset + 6 + j)
        color[i * 4 + j] = gain
      }
      color[i * 4 + 3] = 255
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(position, 3))
    geometry.setAttribute('normal', new BufferAttribute(normal, 4, true))
    geometry.setAttribute('color', new BufferAttribute(color, 4, true))
    geometry.setIndex(
      new BufferAttribute(new Uint16Array(data, offset, length), 1),
    )
    offset += length * 2
    return geometry
  }
  const result = {}
  for (const key of ['crag', 'bluff', 'scree', 'shale'])
    result[key] = { near: read(), far: read() }
  if (offset !== data.byteLength) throw Error('Unexpected sandstone data')
  return result
}
