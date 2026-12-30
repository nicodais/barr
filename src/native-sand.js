import {
  CompressedTexture,
  RGBA_ASTC_4x4_Format,
  RGBA_BPTC_Format,
  RGBA_ETC2_EAC_Format,
  RepeatWrapping,
  SRGBColorSpace,
  LinearFilter,
  LinearMipmapLinearFilter,
} from 'three/webgpu'

// The masters store pigment + roughness and normal XY + grit + roughness.
// Each Web build includes three GPU-native encodings. Fetch just the
// device's two mip chains. No client transcoder or second WASM heap.
export const formats = [
  ['astc', 10, RGBA_ASTC_4x4_Format, 'astc', 'WEBGL_compressed_texture_astc'],
  ['bc7', 7, RGBA_BPTC_Format, 'bc', 'EXT_texture_compression_bptc'],
  ['etc2', 1, RGBA_ETC2_EAC_Format, 'etc2', 'WEBGL_compressed_texture_etc'],
]

export function nativeFormat(r) {
  return formats.find(([, , , gpu, gl]) =>
    r.isWebGPURenderer
      ? r.hasFeature('texture-compression-' + gpu)
      : r.extensions.has(gl),
  )
}

export function readBlocks(buffer, spec, side, grain) {
  const header = new Uint8Array(buffer, 0, 8)
  if (
    header[0] !== 83 ||
    header[1] !== 78 ||
    header[2] !== 68 ||
    header[3] !== 1 ||
    header[4] !== spec[1] ||
    header[5] !== +(side === 512) ||
    header[6] !== +grain ||
    header[7] !== 0 ||
    (side !== 512 && side !== 1024)
  )
    throw Error('Invalid sand texture')
  const levels = []
  let offset = 8
  for (let size = side; size >= 1; size >>= 1) {
    const bytes = Math.max(size, 4) ** 2
    const data = new Uint8Array(buffer, offset, bytes)
    levels.push({ data, width: size, height: size })
    offset += bytes
  }
  if (buffer.byteLength !== offset) throw Error('Wrong sand mip count')
  const map = new CompressedTexture(levels, side, side, spec[2])
  if (!grain) map.colorSpace = SRGBColorSpace
  map.name = grain
    ? 'Sand grain XY · grit · roughness'
    : 'Sand pigment · roughness'
  map.wrapS = map.wrapT = RepeatWrapping
  map.anisotropy = 4
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.needsUpdate = true
  return map
}

export async function nativeSand(r, phone, limited) {
  if (window.shamalLoad || window.Desert.safeGraphics) return null
  const spec = nativeFormat(r)
  if (!spec) return null
  const abort = new AbortController()
  const stop = setTimeout(() => abort.abort(), 8000)
  async function load(grain, side) {
    const path =
      '/sand/' + (grain ? 'grain' : 'bed') + '-' + spec[0] + '-' + side + '.bin'
    const response = await fetch(window.shamalAsset(path), {
      signal: abort.signal,
    })
    if (!response.ok) throw Error('Unavailable sand texture')
    return readBlocks(await response.arrayBuffer(), spec, side, grain)
  }
  try {
    const [base, fine] = await Promise.all([
      load(false, limited || phone ? 512 : 1024),
      load(true, limited ? 512 : 1024),
    ])
    return { base, fine, format: spec[0] }
  } catch {
    abort.abort()
    return null
  } finally {
    clearTimeout(stop)
  }
}

// The original uniform setup asks for all six maps even with the packed
// shader. Resolve the unused colour and roughness slots without JPEG loads.
export function sandAlias(scan, layer) {
  const pair = window.Desert.sandChannels
  if (!pair?.format) return
  if (scan === 'dense_sand') return pair.fine
  if (scan === 'aerial_beach_01' && layer !== 'normal') return pair.base
}
