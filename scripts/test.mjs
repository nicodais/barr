import './test-gameplay.mjs'
import './test-sites.mjs'
import './test-delivery.mjs'
import './test-web-pipeline.mjs'
import './test-launch.mjs'
import './test-traffic-rigs.mjs'
import './test-garden.mjs'
import './audio-test.mjs'
import './test-expedition.mjs'
import './test-challenges.mjs'
import './test-mobile-load.mjs'
import './test-tile-view.mjs'
import './test-dig.mjs'
import './test-scenery.mjs'
import './test-car-contacts.mjs'

import './test-engine-pass.mjs'
import './test-medal-lines.mjs'
import './test-field-race.mjs'
import './test-wake.mjs'
import './test-plume.mjs'
import './test-ground-flow.mjs'
import './test-window-view.mjs'
import './test-forge.mjs'
import './test-berm.mjs'
import './test-material-link.mjs'
import './test-sightlines.mjs'
import './test-ghaf.mjs'
import './test-frame-history.mjs'
import './test-fallout.mjs'
import './test-scatter-stream.mjs'
import './test-patch.mjs'
import './test-sand-rows.mjs'
import './test-pacers.mjs'
import './test-sprint.mjs'
import './test-replay.mjs'
import './test-replay-cuts.mjs'
import './test-film.mjs'
import './test-wheel-camera.mjs'
import './test-clip-window.mjs'
import './test-lines.mjs'
import './test-onboard.mjs'
import './test-tow.mjs'
import './test-shadow.mjs'
import './test-bedrock.mjs'
import './test-herd-ground.mjs'
import './test-dune-grass.mjs'
import './test-minimap.mjs'
import './test-foothills.mjs'
import './test-dune-ridges.mjs'
import './test-tyres.mjs'
import './test-soil.mjs'
import './test-sand-recovery.mjs'
import './test-linespeed.mjs'
import './test-bow.mjs'
import './test-saltation.mjs'
import './test-trails.mjs'
import './test-grain-ranges.mjs'
import './test-gradients.mjs'
import './test-slump.mjs'
import './test-silt.mjs'
import './test-sidewall.mjs'
import './test-tread-fill.mjs'
import './test-load-feedback.mjs'
import './test-clearance.mjs'
import './test-light.mjs'
import './test-talus.mjs'
import './test-driving.mjs'
import './test-driver-language.mjs'
import './test-wadi.mjs'
import './test-wadi-cliffs.mjs'
import './test-karak.mjs'
import './test-performance.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { inflateRawSync } from 'node:zlib'
import { Script } from 'node:vm'
import { execFileSync } from 'node:child_process'
execFileSync(process.execPath, ['scripts/expedition-art-test.mjs'], {
  stdio: 'inherit',
})
execFileSync(process.execPath, ['scripts/test-budget.mjs'], {
  stdio: 'inherit',
})
const read = (name) => readFileSync(name)
const text = (name) => read(name).toString()
const checksum = (b) => createHash('sha256').update(b).digest('hex')
const manifest = JSON.parse(text('dist/bundle.json'))
const game = text('dist/game.js')
const pack = Object.fromEntries(
  Object.entries(manifest.files).map(([key, [mime, len, sha]]) => {
    const data = read('dist' + key)
    assert.equal(data.length, len, key)
    assert.equal(checksum(data), sha, key)
    return [key, [mime, data.toString('base64')]]
  }),
)
new Script(game)
const startup = text('dist/start.js')
new Script(startup)
assert.ok(startup.length < 65000 && !startup.includes('WebGPURenderer'))
assert.ok(text('dist/index.html').includes('data-runtime="/game.js?v='))
assert.ok(!text('dist/index.html').includes('src="/game.js'))
assert.ok(!game.includes('this.director.') && !game.includes('this.subtitles'))
assert.ok(!game.includes('Ahmed. Radio check.'))
assert.ok(game.includes('this.progress.discovered.add(w.id)'))
assert.ok(manifest.files['/field/talus.mesh'])
for (const scan of ['bluff', 'crag', 'crag-normal']) assert.ok(!manifest.files['/field/' + scan + '.webp'])
for (const file of ['grass.webp', 'grass.mesh', 'seed.mesh', 'brush.webp', 'brush.mesh', 'thorn.webp', 'thorn.mesh'])
  assert.ok(!manifest.files['/field/' + file])
for(const id of ['wagon','moto','pickup','buggy'])assert.ok(manifest.files['/field/ride-'+id+'.webp'])

assert.ok(!game.includes('/livery/suhail/'))
assert.ok(game.includes('function OR(){return Promise.resolve(jR)}'))
for (const snippet of [
  'WebGPURenderer',
  'window.Desert.attach',
  'window.Desert.draw',
  'fn swells',
  'vec4 swells(',
  'fn bedRise',
  'float bedRise(',
  'aCenter',
  'aAxes',
  'landscape.glb',
  'landscape.js',
  'vec3 ochre(',
  'vec3 desertAir(',
  'if(uStormLift>.0001)',
  'veil=uStormLift*front',
  'window.Desert.contactTexel',
  'fn flexTyre(',
  'Skipping sand',
  'window.Desert.frameBudget',
  'fn sandFlight',
  'fn desertAir',
  'fn rallyFinish',
  'fn develop',
])
  assert.ok(game.includes(snippet), snippet)
assert.ok(!game.includes('window.G=o'))
assert.ok(!game.includes('window.shoot='))
const full = read('out/' + manifest.offlineName)
assert.equal(checksum(full), manifest.hash)
assert.ok(
  full.equals(
    Buffer.from(
      manifest.first +
        JSON.stringify(pack) +
        manifest.middle +
        game +
        manifest.end,
    ),
  ),
)
const html = text('dist/download.html')
assert.ok(html.includes('href="/guide.html"'))
const guide = text('dist/guide.html')
assert.ok(guide.includes('v0.36 ·') && guide.includes('٠٫٣٦ ·'))
assert.ok(guide.includes('91 mm') && guide.includes('class="phases"'))
assert.ok(
  guide.includes('shamal.lines.1.') && !guide.includes('/* DRIVER LOG */'),
)
for (const [, photo] of guide.matchAll(/(\/guide\/\w+\.jpg)/g))
  assert.ok(read('dist' + photo).length > 15000 && !manifest.files[photo])

assert.ok(html.includes(manifest.hash))
const [, path] = html.match(/id="zip"[^>]+href="([^"]+)"/)
const [, start, end] = html.match(/archive\s*\.slice\((\d+),\s*(\d+)\)/)
const zip = read('dist' + path)
assert.ok(full.equals(inflateRawSync(zip.subarray(+start, +end))))
assert.ok(html.includes((zip.length / 1000000).toFixed(1) + ' MB'))
assert.ok(text('dist/game.css').includes('.api-badge'))
console.log(
  'Verified runtime, ' +
    Object.keys(pack).length +
    ' local assets, browser download and offline archive.',
)

// Exercise both a compacted traffic batch and an animated herd. The test
// uses the real scene types without needing a graphics device.
import * as THREE from 'three/webgpu'
import { visibility } from '../src/visibility.js'
const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 600)
const scatter = new THREE.Group(),
  traffic = new THREE.Group(),
  convoy = new THREE.Group()
scene.add(scatter, traffic, convoy)
const geometry = new THREE.BoxGeometry(1, 1, 1)
const props = new THREE.InstancedMesh(
  geometry,
  new THREE.MeshStandardMaterial(),
  3,
)
const animal = geometry.clone()
const gait = new THREE.InstancedBufferAttribute(new Float32Array([3, 5, 7]), 1)
animal.setAttribute('aGait', gait)
const herd = new THREE.InstancedMesh(animal, new THREE.MeshBasicMaterial(), 3)
traffic.add(props)
scene.add(herd)
for (const mesh of [props, herd]) {
  mesh.setMatrixAt(0, new THREE.Matrix4().makeTranslation(240, 0, -65))
  mesh.setMatrixAt(1, new THREE.Matrix4().makeTranslation(0, 0, -60))
  mesh.setMatrixAt(2, new THREE.Matrix4().makeTranslation(0, 0, 60))
  mesh.castShadow = true
}
const original = herd.instanceMatrix
const plants = new THREE.InstancedMesh(
  geometry,
  new THREE.MeshStandardMaterial(),
  3,
)
plants.name = 'Survey · bush'
scatter.add(plants)
for (const [i, depth] of [315, 190, 60].entries())
  plants.setMatrixAt(i, new THREE.Matrix4().makeTranslation(0, 0, -depth))
const poses = plants.instanceMatrix.array.slice()
const visible = visibility({
  rig: { scene, fog: { far: 500 } },
  chase: { camera },
  tier: 'medium',
  scatter: { group: scatter },
  convoys: { bodies: { group: convoy } },
  dayTraffic: { bodies: { group: traffic } },
})
visible(() => {
  assert.equal(props.count, 1)
  assert.equal(herd.count, 1)
  assert.equal(herd.geometry.attributes.aGait.getX(0), 5)
  assert.equal(herd.instanceMatrix.array[14], -60)
  assert.equal(plants.count, 2)
  const a = plants.instanceMatrix.array
  assert.ok(a[0] > 0.4 && a[0] < 0.5)
  assert.equal(a[5], a[0])
  assert.equal(a[10], a[0])
  assert.equal(a[14], -190)
  assert.equal(a[16], 1)
  assert.equal(a[30], -60)
})
assert.throws(
  () =>
    visible(() => {
      throw Error('interrupted draw')
    }),
  /interrupted draw/,
)
assert.equal(props.count, 3)
assert.equal(herd.count, 3)
assert.equal(herd.instanceMatrix, original)
assert.equal(herd.geometry.attributes.aGait, gait)
assert.equal(plants.count, 3)
assert.deepEqual(plants.instanceMatrix.array, poses)
console.log('Verified visibility, animation indices and state restoration.')

// Mesh headers and indices are consumed by both renderers. Catch truncated
// streams and mismatched normals before shipping the standalone file.
let triangles = 0
for (const id of [
  'scree',
  'shale',
  'crag',
  'bluff',
  'bluff-far',
  'crag-far',
  'scree-far',
  'shale-far',
  'brush',
  'grass',
  'seed',
  'thorn',
]) {
  const folder = ['grass', 'seed', 'brush', 'thorn'].includes(id) ? 'assets' : 'dist'
  const b = read(folder + '/field/' + id + '.mesh'),
    v = b.readUInt32LE(0),
    i = b.readUInt32LE(4)
  assert.equal(b.length, 8 + v * 14 + i * 2)
  if (id.endsWith('-far')) {
    const source = read('dist/field/' + id.slice(0, -4) + '.mesh')
    assert.ok(manifest.files['/field/' + id + '.mesh'])
    assert.ok(i < source.readUInt32LE(4) / 5)
  }
  assert.ok(v > 0 && i > 0 && i % 3 === 0 && i <= 6200 * 3)
  for (let j = 0; j < i; j++) assert.ok(b.readUInt16LE(8 + v * 14 + 2 * j) < v)
  for (let j = 0; j < v; j++) {
    const k = j * 14 + 14
    assert.ok(
      Math.hypot(b.readInt8(k), b.readInt8(k + 1), b.readInt8(k + 2)) <= 128,
    )
  }
  triangles += i / 3
}
assert.ok(game.includes('window.Desert.customise('))
assert.ok(game.includes('window.Desert.field(this)'))
assert.ok(text('dist/download.html').includes('Shamal-0.36-Offline.zip'))
console.log('Verified 12 source field meshes and', triangles, 'triangles.')

import './test-sand.mjs'
import './test-experience.mjs'
// This suite replaces localStorage while it imports fresh careers. Wait
// until the static imports have finished using their own storage doubles.
await import('./test-series.mjs')
await import('./test-crest.mjs')

// Validate geometry in the release and placement on a sloping sand surface.
const { discoveries } = await import('../src/finds.js')
const finds = ['tyre', 'cairn', 'skull', 'sandal', 'chair', 'drum', 'fridge']
const heap = discoveries(
  finds.map((kind, i) => ({ kind, x: i, rot: i * 0.45, z: -i })),
  (x, z) => x * 0.33 - z * 0.4,
)
assert.equal(heap.children.length, 7)
for (const [i, obj] of heap.children.entries()) {
  assert.equal(obj.name, finds[i])
  assert.ok(
    Math.abs(obj.position.y - 0.73 * i) < 1e-6 && obj.children.length > 0,
  )
  for (const { geometry: g } of obj.children) {
    assert.ok(g.boundingSphere.radius > 0 && g.boundingSphere.radius < 3)
    assert.ok(g.index.array.every((x) => x < g.attributes.position.count))
    for (const attr of Object.values(g.attributes))
      assert.ok(attr.array.every(Number.isFinite))
  }
}
for (const hook of [
  'window.Desert.discoveries',
  'window.Desert.circuitProps',
  'window.Desert.landmarks',
])
  assert.ok(game.includes(hook))
console.log('Verified discovery meshes and scene integration')
