// The browser requests exactly one native mip chain per map. Transcode the
// two universal masters here to avoid a second WASM heap on phones.
import fs from 'node:fs'
import { createRequire } from 'node:module'

export async function sandAssets() {
  const lib = 'node_modules/three/examples/jsm/libs/basis/basis_transcoder'
  fs.mkdirSync('out', { recursive: true })
  fs.mkdirSync('dist/sand', { recursive: true })
  fs.copyFileSync(lib + '.js', 'out/basis-transcoder.cjs')
  const basis = await createRequire(import.meta.url)(
    '../out/basis-transcoder.cjs',
  )({
    wasmBinary: fs.readFileSync(lib + '.wasm'),
  })
  basis.initializeBasis()
  for (const name of ['bed', 'grain']) {
    const file = new basis.KTX2File(
      new Uint8Array(fs.readFileSync('assets/sand/' + name + '.ktx2')),
    )
    try {
      if (
        !file.isValid() ||
        !file.isUASTC() ||
        !file.getHasAlpha() ||
        file.getWidth() !== 1024 ||
        file.getHeight() !== 1024 ||
        file.getLevels() !== 11 ||
        !file.startTranscoding()
      )
        throw Error('Unexpected KTX2 master for ' + name)
      // Basis Universal TranscoderFormat constants. All three targets
      // retain independent alpha and encode 4×4 texels in 16 bytes.
      for (const [key, mode] of [
        ['astc', 10],
        ['bc7', 7],
        ['etc2', 1],
      ]) {
        const levels = []
        for (let mip = 0; mip < 11; mip++) {
          const size = Math.max(4, 1024 >> mip)
          const bytes = file.getImageTranscodedSizeInBytes(mip, 0, 0, mode)
          const data = new Uint8Array(bytes)
          if (
            bytes !== size * size ||
            !file.transcodeImage(data, mip, 0, 0, mode, 0, -1, -1)
          )
            throw Error('Cannot transcode ' + name + ' ' + key + ' mip ' + mip)
          levels.push(data)
        }
        for (const first of [0, 1]) {
          const side = 1024 >> first
          const head = Buffer.from([
            83,
            78,
            68,
            1,
            mode,
            first,
            +(name === 'grain'),
            0,
          ])
          fs.writeFileSync(
            'dist/sand/' + name + '-' + key + '-' + side + '.bin',
            Buffer.concat([head, ...levels.slice(first)]),
          )
        }
      }
    } finally {
      file.close()
      file.delete()
    }
  }
}
