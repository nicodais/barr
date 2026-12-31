import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import { windowView } from '../src/window-view.js'

for (const width of [144, 256]) {
  const view = windowView(width),
    image = view.map.image
  const h = new Float32Array(256 * 256)
  const p = new T.Vector3(0, 1, 0)
  const sun = new T.Vector3(0.6, 0.8, 0)
  const tex = (i) => Array.from(image.data.subarray(4 * i, 4 * i + 4))
  const mask = new Uint8Array(h.length)
  const bind = () => view.bind(h, 256, 4, new T.Vector2(-514, -514), mask)
  assert.equal(view.update(p, sun), false)
  bind()
  assert.ok(view.update(p, sun))
  assert.equal(view.update(p, sun), false)
  const revision = view.map.version
  // The terrain atlas may move without changing the visible skyline.
  bind()
  assert.ok(view.update(p, sun))
  assert.equal(view.map.version, revision, 'skip duplicate texture upload')
  const flat = tex(0)
  assert.ok(flat[0] < 126 && flat[1] < 128 && flat[2] > 153)
  // A near crest north and a ridge in the distance to the east.
  for (let i = 124; i <= 132; i++) h[i + 132 * 256] = 11.54
  for (let i = 120; i <= 136; i++) h[i * 256 + 152] = 32
  bind()
  view.update(p, sun)
  assert.equal(view.map.version, revision + 1)
  const north = tex(0),
    east = tex(width / 4)
  assert.ok(north[0] > 181 && north[1] <= 128)
  assert.deepEqual(north, tex(width - 1))
  assert.ok(east[0] < 128 && east[1] >= 158)
  assert.deepEqual(tex(width / 2), flat)
  assert.deepEqual(tex((width * 3) / 4), flat)
  // Drop the car down the slip face and shadow the ridge.
  p.y -= 3
  mask.fill(255)
  assert.ok(view.update(p, sun))
  assert.ok(tex(0)[0] > north[0])
  assert.ok(tex(0)[2] < north[2])
  // A fully missing heightfield must not produce an invented mountain.
  h.fill(-9999)
  bind()
  view.update(p, sun)
  for (let i = 0; i < width; i++) {
    assert.ok(tex(i)[0] < 24)
    assert.ok(tex(i)[1] < 128)
  }
  assert.equal(view.map.wrapS, T.RepeatWrapping)
  view.map.dispose()
}
console.log(
  'Window reflections · both resolutions, cardinal bearings, moving elevation, shaded and missing ridges',
)
