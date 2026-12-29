// Some mobile/WebGPU canvas bridges return transparent black from
// drawImage even in the same task. Copy the freshly submitted texture,
// with one reusable staging buffer, only while an export is requested.
export function frameCopy(source, renderer) {
  const backend = renderer?.backend
  let staging, raw, canvas, ctx
  const release = () => {
    staging?.destroy()
    if (canvas) canvas.width = canvas.height = 1
    staging = canvas = raw = ctx = null
  }
  const pixels = async () => {
    if (!backend?.isWebGPUBackend) return source
    const device = backend.device
    const texture = backend.getContext().getCurrentTexture()
    const { width, height, format } = texture
    const bytesPerRow = Math.ceil(width / 64) * 256
    const size = bytesPerRow * height
    if (
      !['bgra8unorm', 'rgba8unorm'].includes(format) ||
      size > Math.min(device.limits.maxBufferSize, 33554432)
    ) {
      // Unusual HDR formats or a very large display. Use the browser's
      // image encoder so this cannot request an oversized device buffer.
      const picture = await new Promise((done) =>
        source.toBlob(done, 'image/png'),
      )
      if (!picture) throw Error('No frame')
      return createImageBitmap(picture)
    }
    if (!staging || width !== canvas.width || height !== canvas.height) {
      release()
      canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      ctx = canvas.getContext('2d', { alpha: false })
      raw = ctx.createImageData(width, height)
      staging = device.createBuffer({
        size,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
      })
    }
    const encoder = device.createCommandEncoder()
    encoder.copyTextureToBuffer(
      { texture },
      { buffer: staging, bytesPerRow },
      { width, height },
    )
    device.queue.submit([encoder.finish()])
    const buffer = staging
    await buffer.mapAsync(GPUMapMode.READ)
    if (buffer !== staging) throw Error('Capture closed')
    try {
      const input = new Uint8Array(buffer.getMappedRange()),
        output = raw.data
      const length = width * 4
      for (let y = 0; y < height; y++) {
        const start = y * bytesPerRow
        output.set(input.subarray(start, start + length), y * length)
      }
      if (format === 'bgra8unorm') {
        for (let i = 0; i < output.length; i += 4) {
          const r = output[i + 2]
          output[i + 2] = output[i]
          output[i] = r
        }
      }
      ctx.putImageData(raw, 0, 0)
      return canvas
    } finally {
      buffer.unmap()
    }
  }
  return { pixels, release }
}

export async function photograph(source, renderer, stamp) {
  const copy = frameCopy(source, renderer)
  let image, target
  try {
    image = await copy.pixels()
    target = document.createElement('canvas')
    target.width = image.width
    target.height = image.height
    const ctx = target.getContext('2d')
    ctx.drawImage(image, 0, 0)
    stamp(ctx, target.width, target.height)
    return await new Promise((resolve) => target.toBlob(resolve, 'image/png'))
  } catch {
    return null
  } finally {
    image?.close?.()
    if (target) target.width = target.height = 1
    copy.release()
  }
}
