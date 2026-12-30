// Compression is resolved by the browser's streaming decoder. Cap each
// output and reject incomplete files before using the decoded data.
export async function compressed(id, size) {
  if (window.shamalLoad || typeof DecompressionStream !== 'function')
    return null
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 10000)
  try {
    const response = await fetch(window.shamalAsset('/launch/' + id + '.bin'), {
      signal: controller.signal,
    })
    if (!response.ok || !response.body) return null
    const reader = response.body
      .pipeThrough(new DecompressionStream('gzip'))
      .getReader()
    const data = new Uint8Array(size)
    let offset = 0
    while (true) {
      const { done, value } = await reader.read()
      if (done) return offset === size ? data.buffer : null
      if (offset + value.length > size) {
        controller.abort()
        return null
      }
      data.set(value, offset)
      offset += value.length
    }
  } catch {
    return null
  } finally {
    clearTimeout(timeout)
  }
}
