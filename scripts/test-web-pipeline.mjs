import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three/webgpu'
import { formats, nativeFormat, readBlocks } from '../src/native-sand.js'
import { unpackKit } from '../src/landscape-kit.js'
import { decodeKit } from '../src/landscape-codec.js'
import { sourceMeshes, unpackField } from '../src/field-source.js'
import { readTalus } from '../src/talus.js'

const buffer = (path) => Uint8Array.from(readFileSync('dist/' + path)).buffer
const original = (key) => buffer('field/' + key + '.mesh')
const source = buffer('field/landscape.glb')
const kit = unpackKit(await decodeKit(source))
function identical(a, b) {
  assert.deepEqual(a.index?.array, b.index?.array)
  assert.deepEqual(
    Object.keys(a.attributes).sort(),
    Object.keys(b.attributes).sort(),
  )
  for (const [key, attr] of Object.entries(a.attributes)) {
    assert.deepEqual(attr.array, b.attributes[key].array)
    assert.equal(attr.normalized, b.attributes[key].normalized)
    assert.equal(attr.itemSize, b.attributes[key].itemSize)
  }
}
let total = original('talus').byteLength
for (const key of sourceMeshes) {
  const bytes = original(key)
  total += bytes.byteLength
  identical(kit[key], unpackField(key, bytes))
}
for (const [id, levels] of Object.entries(readTalus(original('talus'))))
  for (const [level, geometry] of Object.entries(levels))
    identical(kit.talus[id][level], geometry)
assert(source.byteLength + buffer('field/landscape.js').byteLength < total)
await assert.rejects(decodeKit(source.slice(0, -1)))
const valid = new Uint8Array(source.slice())
valid[0] = 0
await assert.rejects(decodeKit(valid.buffer))
assert.equal(nativeFormat({ extensions: { has: () => false } }), undefined)
for (const spec of formats) {
  assert.equal(
    nativeFormat({ extensions: { has: (k) => k === spec[4] } }),
    spec,
  )
  assert.equal(
    nativeFormat({
      isWebGPURenderer: true,
      hasFeature: (k) => k === 'texture-compression-' + spec[3],
    }),
    spec,
  )
  for (const grain of [true, false]) {
    const maps = [1024, 512].map((side) => {
      const data = buffer(
        'sand/' +
          (grain ? 'grain' : 'bed') +
          '-' +
          spec[0] +
          '-' +
          side +
          '.bin',
      )
      const map = readBlocks(data, spec, side, grain)
      assert.equal(map.format, spec[2])
      assert.equal(map.mipmaps.length, Math.log2(side) + 1)
      assert.equal(map.colorSpace, grain ? T.NoColorSpace : T.SRGBColorSpace)
      assert(!map.flipY && !map.generateMipmaps && map.isCompressedTexture)
      assert.equal(map.wrapS, T.RepeatWrapping)
      assert.throws(() => readBlocks(data.slice(0, -1), spec, side, grain))
      assert.throws(() => readBlocks(data, spec, side, !grain))
      for (const [i, level] of map.mipmaps.entries()) {
        assert.equal(level.width, side >> i)
        assert.equal(level.height, side >> i)
        assert.equal(level.data.length, Math.max(4, side >> i) ** 2)
      }
      return map
    })
    for (const [i, level] of maps[1].mipmaps.entries())
      assert.deepEqual(level.data, maps[0].mipmaps[i + 1].data)
  }
}
console.log(
  '14 lossless landscape meshes, three KTX2 targets, complete mip chains and invalid data checks passed',
)
