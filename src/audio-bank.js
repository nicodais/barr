// Supplemental CC0 recordings in assets/field/audio-credits.md. Fetch
// once, only after sound is unlocked, from the game or its offline Blob.
const count = 14,
  rate = 18000
export async function decodeBank(ctx, bytes) {
  const data = new DataView(bytes)
  if (
    data.byteLength < 8 ||
    data.getUint32(0) !== 0x44523330 ||
    data.getUint16(4, true) !== rate ||
    data.getUint16(6, true) !== count
  )
    throw Error('Unexpected vehicle recording bank')
  const bank = []
  // Bound decoding work on older phones. The original engine continues
  // to play during loading. No additional thread or shared memory needed.
  let pos = 8,
    start = performance.now()
  for (let k = 0; k < count; k++) {
    const n = data.getUint32(pos, true)
    pos += 4
    if (n < 150 || n > rate * 3 || pos + 2 * n > bytes.byteLength)
      throw Error('Unexpected vehicle sample length')
    const buffer = ctx.createBuffer(1, n, rate),
      ch = buffer.getChannelData(0)
    for (let offset = 0; offset < n; offset += 2048) {
      const end = Math.min(offset + 2048, n)
      for (let i = offset; i < end; i++, pos += 2)
        ch[i] = data.getInt16(pos, true) / 32768
      if (performance.now() - start > 2.5) {
        if (globalThis.scheduler?.yield) await globalThis.scheduler.yield()
        else await new Promise((resolve) => setTimeout(resolve, 0))
        start = performance.now()
      }
    }
    bank.push(buffer)
  }
  if (pos !== bytes.byteLength) throw Error('Unexpected vehicle recording data')
  return bank
}
export async function loadBank(ctx) {
  const reply = await fetch(window.shamalAsset('/field/audio-drive.bin'))
  if (!reply.ok) throw Error('Vehicle effects unavailable')
  return decodeBank(ctx, await reply.arrayBuffer())
}
