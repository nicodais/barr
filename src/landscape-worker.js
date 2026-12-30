import { decodeKit } from './landscape-codec.js'

self.onmessage = async ({ data }) => {
  try {
    const kit = await decodeKit(data)
    const buffers = Object.values(kit).flatMap((mesh) =>
      Object.values(mesh).map((a) => a.buffer),
    )
    self.postMessage(kit, buffers)
  } catch {
    self.postMessage(null)
  }
}
