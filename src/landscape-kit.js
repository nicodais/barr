import { BufferAttribute, BufferGeometry } from 'three/webgpu'
import { readTalus } from './talus.js'
import { sourceMeshes, unpackField } from './field-source.js'

const asset = (id) => window.shamalAsset('/field/' + id)
async function bytes(id, signal) {
  const response = await fetch(asset(id), { signal })
  if (!response.ok) throw Error('Missing field asset ' + id)
  return response.arrayBuffer()
}

export function unpackKit(kit) {
  function geometry(name) {
    const { position, normal, color, uv, indices } = kit[name]
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(position, 3))
    if (normal)
      g.setAttribute(
        'normal',
        new BufferAttribute(normal, color ? 4 : 3, !!color),
      )
    if (color) g.setAttribute('color', new BufferAttribute(color, 4, true))
    if (uv) g.setAttribute('uv', new BufferAttribute(uv, 2))
    if (indices) g.setIndex(new BufferAttribute(indices, 1))
    if (uv) g.computeBoundingSphere()
    return g
  }
  const result = { talus: {} }
  for (const id of sourceMeshes) result[id] = geometry(id)
  for (const name of ['crag', 'bluff', 'scree', 'shale']) {
    const key = 'talus/' + name
    result.talus[name] = {
      near: geometry(key + '-near'),
      far: geometry(key + '-far'),
    }
  }
  return result
}

async function fromWorker() {
  const worker = new Worker(asset('landscape.js'))
  const cancel = new AbortController()
  let timer
  try {
    const kit = await new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(Error('Field worker timeout')), 8000)
      worker.onerror = (e) => {
        e.preventDefault()
        reject(Error('Field worker blocked'))
      }
      worker.onmessageerror = () => reject(Error('Unreadable field kit'))
      worker.onmessage = (e) =>
        e.data ? resolve(e.data) : reject(Error('Cannot decode field kit'))
      bytes('landscape.glb', cancel.signal)
        .then((data) => worker.postMessage(data, [data]))
        .catch(reject)
    })
    return unpackKit(kit)
  } finally {
    clearTimeout(timer)
    cancel.abort()
    worker.terminate()
  }
}

export async function landscapeKit(g) {
  try {
    const kit = await fromWorker()
    g.fieldSource = 'meshopt'
    return kit
  } catch {
    // Some embedded browsers block worker creation from the offline URL.
    const kit = {}
    await Promise.all(
      [...sourceMeshes, 'talus'].map(async (id) => {
        const data = await bytes(id + '.mesh')
        kit[id] = id === 'talus' ? readTalus(data) : unpackField(id, data)
      }),
    )
    g.fieldSource = 'source'
    return kit
  }
}
