// Build the exact same sky lookup and half floats as the runtime loader.
// The standalone version continues to carry only the original sources.
import fs from 'node:fs'
import { gzipSync } from 'node:zlib'
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js'
import { conditionSky, readSky, skyPlate } from '../src/sky.js'

export function packLaunch(game) {
  const path = 'dist/launch/'
  fs.mkdirSync(path, { recursive: true })
  const write = (id, bytes) =>
    fs.writeFileSync(path + id + '.bin', gzipSync(bytes, { level: 6 }))
  for (const id of ['camel', 'gazelle'])
    write(id, fs.readFileSync('base/models/' + id + '.mesh'))
  const hdr = fs.readFileSync('base/textures/aarfontein_pan_1k.hdr')
  const image = new HDRLoader().parse(Uint8Array.from(hdr).buffer)
  readSky({ image, type: image.type })
  conditionSky(image, true)
  if (image.width !== 512 || image.height !== 256)
    throw Error('Unexpected sky size')
  write(
    'sky',
    Buffer.concat([
      Buffer.from(image.data.buffer),
      Buffer.from(skyPlate.image.data),
    ]),
  )
  const wasm = game.match(/py\.toByteArray\("(AGFzb[A-Za-z0-9+/=]+)"\)\.buffer/)
  if (!wasm) throw Error('Cannot locate the pinned Rapier module')
  const binary = Buffer.from(wasm[1], 'base64')
  if (!WebAssembly.validate(binary)) throw Error('Invalid physics module')
  write('drive', binary)
  fs.writeFileSync(path + 'drive.wasm', binary)
  return { expression: wasm[0], size: binary.length }
}
