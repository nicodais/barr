import {
  DataTexture,
  HalfFloatType,
  LinearSRGBColorSpace,
  RGBAFormat,
} from 'three/webgpu'

import { compressed } from './launch-stream.js'

export async function animalMesh(id) {
  const queued = window.ShamalStart?.wildlife
  const buffer = queued?.get(id)
  queued?.delete(id)
  const data = await (buffer ||
    compressed(id, id === 'camel' ? 1618728 : 1274524))
  if (data) return data
  const response = await fetch(window.shamalAsset('/models/' + id + '.mesh'))
  if (!response.ok) throw Error('Could not load ' + id + ' model')
  return response.arrayBuffer()
}

export async function smallSky(plate) {
  const bytes = 512 * 256 * 4 * 2
  const data = await compressed('sky', bytes + plate.image.data.byteLength)
  if (!data) return null
  plate.image.data.set(new Uint8Array(data, bytes))
  plate.needsUpdate = true
  const map = new DataTexture(
    new Uint16Array(data, 0, bytes / 2),
    512,
    256,
    RGBAFormat,
    HalfFloatType,
  )
  map.flipY = true
  map.colorSpace = LinearSRGBColorSpace
  map.needsUpdate = true
  return map
}
