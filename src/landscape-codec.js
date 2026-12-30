import { MeshoptDecoder } from 'meshoptimizer/meshopt_decoder.module.js'

// Reader for the baked landscape GLB only. Validate sizes before allocating,
// cap all output, and transfer the decoded buffers without another copy.
export async function decodeKit(data) {
  const v = new DataView(data)
  const word = (i) => v.getUint32(i, true)
  const length = word(12)
  const start = length + 28
  if (
    word(0) !== 0x46546c67 ||
    word(4) !== 2 ||
    word(8) !== data.byteLength ||
    length > 65536 ||
    word(16) !== 0x4e4f534a ||
    word(start - 4) !== 0x004e4942 ||
    start + word(start - 8) !== data.byteLength
  )
    throw Error('Invalid field kit')
  const json = JSON.parse(
    new TextDecoder().decode(new Uint8Array(data, 20, length)),
  )
  // Two cliff hulls, four gravel surfaces and eight talus meshes.
  if (json.meshes.length !== 14 || json.bufferViews.length > 80)
    throw Error('Invalid landscape')
  await MeshoptDecoder.ready
  let budget = 2 * 1024 * 1024
  function read(accessor, name) {
    const a = json.accessors[accessor]
    const view = json.bufferViews[a.bufferView]
    const ext = view.extensions.EXT_meshopt_compression
    const { byteOffset, byteLength, byteStride, count, mode } = ext
    const index = name === 'indices'
    const format = {
      5126: Float32Array,
      5123: Uint16Array,
      5120: Int8Array,
      5121: Uint8Array,
    }[a.componentType]
    if (
      !format ||
      !Number.isInteger(count) ||
      count < 1 ||
      count > 65536 ||
      ![2, 4, 8, 12].includes(byteStride) ||
      count !== a.count ||
      view.byteLength !== byteStride * count ||
      (budget -= view.byteLength) < 0 ||
      mode !== (index ? 'INDICES' : 'ATTRIBUTES') ||
      (index && (byteStride !== 2 || format !== Uint16Array)) ||
      !Number.isInteger(byteOffset) ||
      !Number.isInteger(byteLength) ||
      byteOffset < 0 ||
      byteLength < 1 ||
      start + byteOffset + byteLength > data.byteLength
    )
      throw Error('Invalid field stream')
    const bytes = new Uint8Array(view.byteLength)
    MeshoptDecoder.decodeGltfBuffer(
      bytes,
      count,
      byteStride,
      new Uint8Array(data, start + byteOffset, byteLength),
      mode,
    )
    return new format(bytes.buffer)
  }
  const kit = Object.create(null)
  for (const mesh of json.meshes) {
    const { attributes, indices } = mesh.primitives[0]
    const result = { position: read(attributes.POSITION, 'position') }
    for (const [id, key] of [
      ['NORMAL', 'normal'],
      ['COLOR_0', 'color'],
      ['TEXCOORD_0', 'uv'],
    ])
      if (attributes[id] != null) result[key] = read(attributes[id], key)
    if (indices != null) result.indices = read(indices, 'indices')
    kit[mesh.name] = result
  }
  return kit
}
