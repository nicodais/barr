import { DataTexture } from 'three/webgpu'

// Both sand shaders use identical texture coordinates for grit, relief
// and roughness. Co-locate them in the existing relief texel. Calculate
// grit in linear light before it goes through the mip chain.
const linear = Float32Array.from({ length: 256 }, (_, byte) => {
  const n = byte / 255
  return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4
})

export function combine(image, rough, pigment) {
  for (let i = 0; i < image.length; i += 4) {
    image[i + 3] = rough[i]
    if (pigment) {
      image[i + 2] = Math.round(
        255 *
          (0.29 * linear[pigment[i]] +
            0.58 * linear[pigment[i + 1]] +
            0.13 * linear[pigment[i + 2]]),
      )
    }
  }
  return image
}

function layer(source, rough, color) {
  const { width, height } = source.image
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx || !width || !height) throw Error('Missing scan')
  // DataTexture has no implicit Y flip. Do that in the original draw
  // and write raw bytes, avoiding premultiplied-alpha loss in the canvas.
  if (source.flipY) ctx.setTransform(1, 0, 0, -1, 0, height)
  const read = (t) => {
    ctx.drawImage(t.image, 0, 0, width, height)
    return ctx.getImageData(0, 0, width, height).data
  }
  const data = combine(read(source), read(rough), color && read(color))
  canvas.width = canvas.height = 1
  const texture = new DataTexture(new Uint8Array(data.buffer), width, height)
  texture.name =
    'Sand · ' + (color ? 'relief, grit and roughness' : 'colour and roughness')
  texture.colorSpace = source.colorSpace
  texture.generateMipmaps = source.generateMipmaps
  texture.anisotropy = source.anisotropy
  texture.wrapS = source.wrapS
  texture.wrapT = source.wrapT
  texture.minFilter = source.minFilter
  texture.magFilter = source.magFilter
  texture.needsUpdate = true
  return texture
}

export function packSand(maps, cache) {
  // A missing offline asset or a browser blocking pixel reads should
  // leave all original samplers available.
  if (maps.some((t) => !t.image?.width)) return
  try {
    const base = layer(maps[0], maps[4])
    const fine = layer(maps[3], maps[5], maps[2])
    // Both layers succeeded. Retire just their source images from the
    // engine cache. The independent ripple normal is still sampled.
    if (cache)
      for (const [id, source] of cache)
        if (source !== maps[1] && maps.includes(source)) cache.delete(id)
    return { base, fine }
  } catch {
    return
  }
}

// The two encodings have the same channel layout. Panel dust, scenery
// and the bed can all sample the same linear grit in the blue channel.
export function packedMaps({ base, fine }, ripple) {
  const maps = [base, ripple, fine, fine, base, fine]
  maps.combined = true
  maps.pigment = 'b'
  return maps
}

export function bindSand(shader) {
  const maps = window.Desert.sandChannels
  if (!maps) return
  shader.uniforms.uSandColor.value = maps.base
  shader.uniforms.uGrainNormal.value = maps.fine
  shader.fragmentShader = '#define SHAMAL_COMBINED\n' + shader.fragmentShader
}
