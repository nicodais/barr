import { MeshoptEncoder } from 'meshoptimizer'
import { build } from 'esbuild'
import fs from 'node:fs'
import { sourceMeshes, unpackField } from '../src/field-source.js'
import { readTalus } from '../src/talus.js'

// GLB 2.0 with individually compressed buffer views. Keep the order of
// every triangle and the exact float positions used by contacts and cameras.
export async function packField() {
  await MeshoptEncoder.ready
  const extension = 'EXT_meshopt_compression'
  const bin = { byteLength: 0 }
  const raw = { byteLength: 0, extensions: { [extension]: { fallback: true } } }
  const required = [extension, 'KHR_mesh_quantization']
  const doc = {
    asset: { version: '2.0', generator: 'Shamal' },
    scene: 0,
    scenes: [{ nodes: [] }],
    nodes: [],
    meshes: [],
    buffers: [bin, raw],
    bufferViews: [],
    accessors: [],
    extensionsRequired: required,
    extensionsUsed: required,
  }
  const chunks = []
  function stream(a, semantic) {
    const index = semantic === 'indices'
    const bytes = new Uint8Array(
      a.array.buffer,
      a.array.byteOffset,
      a.array.byteLength,
    )
    const stride = bytes.length / a.count
    const mode = index ? 'INDICES' : 'ATTRIBUTES'
    const packed = MeshoptEncoder.encodeGltfBuffer(bytes, a.count, stride, mode)
    const ext = {
      buffer: 0,
      byteOffset: bin.byteLength,
      byteLength: packed.length,
      byteStride: stride,
      count: a.count,
      mode,
    }
    const view = {
      buffer: 1,
      byteOffset: raw.byteLength,
      byteLength: bytes.length,
      target: index ? 34963 : 34962,
      extensions: { [extension]: ext },
    }
    if (!index) view.byteStride = stride
    const componentType = {
      Float32Array: 5126,
      Uint16Array: 5123,
      Int8Array: 5120,
      Uint8Array: 5121,
    }[a.array.constructor.name]
    const type = index
      ? 'SCALAR'
      : semantic === 'NORMAL'
        ? 'VEC3'
        : 'VEC' + a.itemSize
    const access = {
      bufferView: doc.bufferViews.length,
      componentType,
      count: a.count,
      type,
    }
    if (a.normalized) access.normalized = true
    if (semantic === 'POSITION') {
      access.min = [Infinity, Infinity, Infinity]
      access.max = [-Infinity, -Infinity, -Infinity]
      for (let i = 0; i < a.array.length; i++) {
        access.min[i % 3] = Math.min(access.min[i % 3], a.array[i])
        access.max[i % 3] = Math.max(access.max[i % 3], a.array[i])
      }
    }
    chunks.push(packed, Buffer.alloc(-packed.length & 3))
    bin.byteLength += (packed.length + 3) & ~3
    raw.byteLength += (bytes.length + 3) & ~3
    doc.bufferViews.push(view)
    return doc.accessors.push(access) - 1
  }
  function add(name, geometry) {
    const attributes = {}
    for (const [prop, semantic] of Object.entries({
      position: 'POSITION',
      normal: 'NORMAL',
      uv: 'TEXCOORD_0',
      color: 'COLOR_0',
    })) {
      if (geometry.attributes[prop])
        attributes[semantic] = stream(geometry.attributes[prop], semantic)
    }
    const primitive = { attributes, mode: geometry.index ? 4 : 0 }
    if (geometry.index) primitive.indices = stream(geometry.index, 'indices')
    doc.scenes[0].nodes.push(doc.nodes.length)
    doc.nodes.push({ mesh: doc.meshes.length, name })
    doc.meshes.push({ name, primitives: [primitive] })
  }
  function read(id) {
    return new Uint8Array(fs.readFileSync('assets/field/' + id + '.mesh'))
      .buffer
  }
  for (const id of sourceMeshes) add(id, unpackField(id, read(id)))
  for (const [name, levels] of Object.entries(readTalus(read('talus'))))
    for (const [lod, mesh] of Object.entries(levels))
      add('talus/' + name + '-' + lod, mesh)
  const json = JSON.stringify(doc)
  const metadata = Buffer.from(json + ' '.repeat(-json.length & 3))
  const words = (...values) => {
    const b = Buffer.alloc(4 * values.length)
    values.forEach((v, i) => b.writeUInt32LE(v, 4 * i))
    return b
  }
  const glb = Buffer.concat([
    words(
      0x46546c67,
      2,
      28 + metadata.length + bin.byteLength,
      metadata.length,
      0x4e4f534a,
    ),
    metadata,
    words(bin.byteLength, 0x004e4942),
    ...chunks,
  ])
  fs.writeFileSync('dist/field/landscape.glb', glb)
  await build({
    entryPoints: ['src/landscape-worker.js'],
    bundle: true,
    format: 'iife',
    target: 'es2022',
    minify: true,
    legalComments: 'eof',
    outfile: 'dist/field/landscape.js',
    banner: {
      js:
        '/*! ' +
        fs.readFileSync('node_modules/meshoptimizer/LICENSE.md', 'utf8') +
        ' */',
    },
  })
}
