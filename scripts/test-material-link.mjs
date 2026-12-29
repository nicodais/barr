import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import NodeLibrary from 'three/src/renderers/common/nodes/NodeLibrary.js'
import { nodeCopy } from '../src/material-link.js'

const lib = new NodeLibrary()
lib.addMaterial(T.MeshPhysicalNodeMaterial, 'MeshPhysicalMaterial')
for (let n = 0; n < 50; n++) {
  const paint = new T.MeshPhysicalMaterial()
  let released = 0,
    converted = 0
  const art = new T.Texture()
  art.addEventListener('dispose', () => released++)
  paint.addEventListener('dispose', () => art.dispose())
  const gpu = nodeCopy(lib, paint)
  assert.ok(gpu.isNodeMaterial)
  assert.equal(nodeCopy(lib, gpu), null)
  assert.notEqual(gpu._listeners, paint._listeners)
  gpu.addEventListener('dispose', () => converted++)
  paint.dispose()
  assert.equal(released, 1)
  assert.equal(converted, 1)
}
console.log(
  'Verified independent artwork and GPU material release on 50 vehicle changes.',
)
