import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import { Batch, floorOf, local } from '../src/expedition-art-mesh.js'
import { circuits, droop, planIndustrial } from '../src/industrial-layout.js'
import { site } from '../src/sites.js'
import { cafes, deliveryDistrict } from '../src/delivery.js'
import { serviceStop } from '../src/delivery-stop.js'
import { onServicePad, servicePads } from '../src/footing.js'
import {
  outcropSamples,
  prepareScenery,
  regionSamples,
  scenerySamples,
} from '../src/grid-start.js'
import { sandLight } from '../src/sand-light.js'
import { discoveries } from '../src/finds.js'
import { discoveryInfo, saveDiscoveries } from '../src/discovery.js'
import { sharjah, sharjahParts } from '../src/sharjah-layout.js'
import { inCorridor } from '../src/sprint.js'
import { onTrail } from '../src/challenges.js'
import { stonePool, uploadPrefix } from '../src/scatter-lod.js'
import { disposeRegion } from '../src/landmark-batch.js'

{
  const worldProps = new T.Group()
  const geo = new T.BoxGeometry()
  const atlas = new T.Texture()
  const mats = [
    new T.MeshBasicMaterial(),
    new T.MeshStandardMaterial({ map: atlas }),
  ]
  const reflected = new T.MeshBasicMaterial()
  const instanced = new T.InstancedMesh(geo, mats[0], 4)
  const pool = new T.Mesh(geo, reflected)
  // A mesh from another Three bundle has flags but a distinct constructor.
  const foreign = Object.assign(new T.Object3D(), {
    isMesh: true,
    geometry: geo,
    material: mats,
  })
  foreign.visible = false
  worldProps.add(instanced, foreign, pool, new T.Mesh(geo, mats[0]))
  const retired = []
  for (const asset of [geo, ...mats, instanced, reflected, atlas])
    asset.addEventListener('dispose', () => retired.push(asset))
  disposeRegion({ worldProps, releasePool: () => (pool.material = mats[1]) })
  assert.equal(worldProps.children.length, 0)
  assert.equal(retired.length, 4)
  for (const asset of [geo, ...mats, instanced])
    assert.ok(retired.includes(asset))
}

for (const fail of ['load', 'compile', null]) {
  const material = new T.MeshStandardMaterial()
  const geo = new T.BoxGeometry()
  const worldProps = new T.Group().add(
    new T.Mesh(geo, material),
    new T.Mesh(geo, material),
  )
  const events = []
  material.addEventListener('dispose', () => events.push('material'))
  geo.addEventListener('dispose', () => events.push('geometry'))
  const step = (name) => {
    events.push(name)
    if (name === fail) throw Error(name)
  }
  const change = () =>
    disposeRegion(
      {
        worldProps,
        linkRegion() {
          step('compile')
        },
      },
      () => {
        assert.equal(worldProps.children.length, 0)
        step('load')
      },
    )
  if (fail) assert.throws(change, new RegExp(fail))
  else change()
  assert.deepEqual(
    events,
    fail === 'load'
      ? ['geometry', 'load', 'material']
      : ['geometry', 'load', 'compile', 'material'],
  )
}

// Use the same layout as the map and collision adapter.
const source = readFileSync('base/game.js', 'utf8')
const first = source.indexOf('gG=[{')
assert(first > 0)
const palms = Function(
  'return ' + source.slice(first + 3, source.indexOf(']', first) + 1),
)()
const start = source.indexOf('function sC(C,A,I,g,i,B,Q=0)')
const end = source.indexOf('function Af()', start)
const valves = source.match(/Xp=(\[\[.*?\]\]);/)[1]
assert.ok(start > 0 && end > start && end - start < 5000)
const shapes = Function(
  'gG',
  'Xp',
  source.slice(start, end) + 'return $F',
)(palms, Function('return ' + valves)())
const material = (color) => new T.MeshStandardMaterial({ color })
const ground = (x, z) => 0.22 * x + 0.03 * z + 1.2 * Math.cos(0.42 * z)
const pos = { x: 127.4, z: -31.05 }

// The flag and crate should cast shadows at the same coordinates as
// their soft contacts, including at diagonally facing cafés.
for (const [i, cafe] of cafes.entries()) {
  const loc = deliveryDistrict({}).pois[i]
  const root = site(loc, ground, material, palms, true, shapes)
  const shadows = root.userData.sunShapes
  const d = Math.hypot(cafe.dx, cafe.dz)
  const sin = -cafe.dx / d,
    cos = -cafe.dz / d
  const p = root.getObjectByName('Structures').geometry.attributes.position
  for (const part of [shapes('teastand')[1], loc.service.contacts[0]]) {
    const x = loc.x + cos * part.x + sin * part.z
    const z = loc.z - sin * part.x + cos * part.z
    assert(shadows.some(([u, v]) => Math.hypot(x - u, z - v) < 0.001))
    if (part.kind !== 'cyl') continue
    let bottom = Infinity
    for (let j = 0; j < p.count; j++) {
      if (Math.hypot(x - p.getX(j), z - p.getZ(j)) < 0.07)
        bottom = Math.min(bottom, p.getY(j))
    }
    assert(Math.abs(bottom + 0.18 - floorOf({ groundAt: ground })(x, z)) < 0.01)
  }
}

// Karak counters share their placement with vehicle contacts. Test each
// rotated serving ledge on a slope, including the packed geometry budget.
{
  const sites = deliveryDistrict({}).pois
  const pads = servicePads(sites)
  assert.equal(pads.length, sites.length)
  assert.deepEqual(servicePads([{ id: 'falaj' }]), [])
  const floor = floorOf({ groundAt: ground })
  let bytes = 0,
    figures = 0
  for (const [i, p] of sites.entries()) {
    const pad = pads[i]
    assert.ok(onServicePad(pads, pad.x + pad.r + 0.17, pad.z, 0.5))
    assert.ok(!onServicePad(pads, pad.x + pad.r + 0.37, pad.z, 0.5))
    const s = p.service
    if (s.cafe) continue
    // A counter can have a clear approach while the queue is inside
    // a wall. Include both the customer footprint and a walking margin.
    for (const box of sharjahParts(p) || []) {
      const dx = Math.max(0, Math.abs(pad.x - p.x - box.x) - box.hx)
      const dz = Math.max(0, Math.abs(pad.z - p.z - box.z) - box.hz)
      assert(Math.hypot(dx, dz) > pad.r + 1, 'Queue inside ' + box.part)
    }
    const f = local({ ...p, yaw: 0 }, floor)
    const body = new Batch(),
      fine = new Batch(),
      shadows = []
    serviceStop(p, body, fine, f, (...v) => shadows.push(v))
    const people = shadows.filter(([, , r]) => r === 0.28)
    assert.equal(people.length, s.count)
    figures += people.length
    const points = []
    for (const b of [body, fine]) {
      const geo = b.geometry()
      const pos = geo.getAttribute('position')
      assert.ok(geo.getAttribute('normal').array.every(Number.isFinite))
      bytes += pos.count * 32 + geo.index.count * 2
      for (let j = 0; j < pos.count; j++)
        points.push(new T.Vector3().fromBufferAttribute(pos, j))
      geo.dispose()
    }
    for (const [x, z, , h] of people) {
      const X = x + p.x,
        Z = z + p.z
      const ring = points.filter((q) => Math.hypot(q.x - X, q.z - Z) < 0.23)
      assert(h > 1.65 && h < 1.88)
      assert(onServicePad(pads, X, Z, 0))
      assert(ring.some((q) => q.y < floor(q.x, q.z)))
      assert(ring.some((q) => Math.abs(q.y - floor(X, Z) - h) < 0.01))
    }
    for (const side of [-1, 1])
      for (const z of [0.75, 1.25]) {
        const x = s.half * side
        const X = p.x + s.x + x * s.cos + z * s.sin
        const Z = p.z + s.z + z * s.cos - x * s.sin
        assert(
          points.some(
            (q) => Math.hypot(q.x - X, q.z - Z) < 0.001 && q.y < floor(X, Z),
          ),
        )
      }
  }
  assert.equal(figures, 18)
  assert.ok(bytes < 350 * 1024)
}

// Read the actual catalogue and both sets of convoy paths from the
// pinned runtime so that checks follow the game rather than a fixture.
{
  function literal(from, to, context) {
    const a = source.indexOf(from),
      b = source.indexOf(to, a)
    assert(a > 0 && b > a)
    return Function('vI', 'return ' + source.slice(a + 3, b + 1))(context)
  }
  const photos = literal('vI={falaj:', '}});var Wl,')
  const original = literal('Wl=[{id:"fossilbed"', ']});var zl,', photos)
  const routes = [
    ...literal('wh=[{cx:', '],yh=class'),
    ...literal('Dh=[{cx:', '],qG='),
  ]
  const updated = sharjah(original, photos)
  assert.equal(new Set(updated.map((p) => p.id)).size, 12)
  assert.deepEqual(
    updated.slice(0, 10).map((p) => p.id),
    original.map((p) => p.id),
  )
  const eye = new T.Vector3()
  let storageBytes = 0,
    distant = 0
  for (const [id, credit] of Object.entries({
    watchtower: 'watchtower',
    almadam: 'bigred',
    camelrock: 'ramp',
    falaj: 'falaj',
  })) {
    const p = updated.find((p) => p.id === id)
    const { x, z } = p
    const localized = discoveryInfo(p, 'fossilrock')
    for (const key of ['title', 'body', 'photoAlt'])
      assert.match(localized.info[key], /\p{Script=Arabic}/u)
    for (const key of ['credit', 'license', 'licenseUrl', 'source', 'photo']) {
      assert(photos[credit][key])
      assert.equal(localized.info[key], photos[credit][key])
    }
    if (id === 'falaj') continue
    if (id === 'almadam') {
      assert(p.drift(-6, 8) > 1.5 && p.drift(6, 2) > 1.2)
      for (let z = -24; z <= 24; z += 2)
        for (let x = -26; x <= 26; x += 2) {
          const y = p.drift(x, z)
          if (Math.abs(x) <= 2) assert.equal(y, 0)
          assert(
            y >= 0 &&
              y < 2 &&
              Math.abs(p.drift(x + 2, z) - y) < 1.35 &&
              Math.abs(p.drift(x, z + 2) - y) < 1.35,
          )
        }
    }
    assert(
      !inCorridor('fossilrock', x, z, 32) && !onTrail('fossilrock', x, z, 32),
    )
    for (const r of routes) {
      const c = Math.cos(r.bearing),
        s = Math.sin(r.bearing)
      for (let t = 0; t < Math.PI * 2; t += 0.003) {
        const a = r.major * Math.cos(t),
          b = r.minor * Math.sin(t)
        assert(
          Math.hypot(x - r.cx - a * c + b * s, z - r.cz - b * c - a * s) >
            (id === 'watchtower' ? 20 : 29),
          id,
        )
      }
    }
    if (id !== 'watchtower')
      for (const q of updated)
        if (q !== p) assert(Math.hypot(x - q.x, z - q.z) > p.radius + q.radius)
    const root = site(p, () => 0, material, palms, true, shapes, 'fossilrock')
    const { sunShapes, landmarkBounds: bounds } = root.userData
    assert(sunShapes.length > 0 && sunShapes.length < 60)
    for (const a of sunShapes) assert(a.every(Number.isFinite))
    const detailed = root.children.filter((o) => o.visible)
    assert(detailed.length > 0 && detailed.length <= 3)
    for (const { geometry: g } of root.children) {
      const positions = g.attributes.position
      assert(g.index.array.every((k) => k < positions.count))
      for (const attribute of Object.values(g.attributes)) {
        assert(attribute.array.every(Number.isFinite))
        storageBytes += attribute.array.byteLength
      }
      storageBytes += g.index.array.byteLength
      for (let i = 0; i < positions.count; i++)
        assert(bounds.containsPoint(eye.fromBufferAttribute(positions, i)))
    }
    root.chooseDetail(eye.set(x + 275, 4, z), 320)
    const far = root.children.filter((o) => o.visible)
    assert.equal(far.length, 1)
    distant += far[0].geometry.index.count / 3
    assert(!detailed.includes(far[0]))
    root.chooseDetail(eye.set(x, 4, z), 320)
    assert.deepEqual(
      root.children.filter((o) => o.visible),
      detailed,
    )
  }
  // Fit all three sights and their distant profiles within the old
  // watchtower's geometry allocation.
  assert(storageBytes < 1265 * 1024 && distant < 1600)
  let data = '{"discovered":["almadam","camelrock"]}'
  const storage = {
    getItem: () => data,
    setItem: (_, v) => {
      data = v
    },
  }
  saveDiscoveries(
    'dune.progress.v1',
    new Set(['watchtower', 'almadam']),
    storage,
  )
  assert.deepEqual(JSON.parse(data).discovered.sort(), [
    'almadam',
    'camelrock',
    'watchtower',
  ])
  data = '{'
  saveDiscoveries('dune.progress.v1', new Set(['almadam']), storage)
  assert.deepEqual(JSON.parse(data).discovered, ['almadam'])
  assert.doesNotThrow(() => saveDiscoveries('dune.progress.v1', new Set(), {}))
  console.log(
    'Sharjah · 12 discoveries, Arabic credits, six traffic paths, geometry bytes',
    storageBytes,
    'distant triangles',
    distant,
  )
}
function lightRig(item) {
  const cluster = new T.Group().add(item)
  const g = {
    worldProps: new T.Group().add(cluster),
    terrain: { surface: { time: 0 }, sand: {} },
    rig: { scene: new T.Scene(), sun: { castShadow: false } },
    scatter: { group: new T.Group() },
    settings: { region: 'liwa' },
    sunDir: new T.Vector3(0.48, 0.8, 0.18).normalize(),
    renderPos: new T.Vector3(pos.x, 0, pos.z),
  }
  return { g, cluster, update: sandLight(g) }
}
function checkWallShadow(item) {
  const { g, cluster, update } = lightRig(item)
  g.sunDir.set(1, 1, 0).normalize()
  update()
  const { uScatterShade, uScatterBounds } = g.terrain.sand
  const { data, width } = uScatterShade.value.image
  const bounds = uScatterBounds.value
  const index = (v) => Math.floor(v * bounds.z * width)
  const sample = (x, z, c = 1) =>
    data[
      4 * (index(pos.x + x - bounds.x) + width * index(pos.z + z - bounds.y)) +
        c
    ]
  // A solid shaft still blocks direct sunlight 2.5m off its axis.
  assert(sample(-9, 2.5) > 210)
  assert.equal(sample(-9, 6), 0)
  assert.equal(sample(9, 0), 0)
  const contact = sample(5.36, 0, 0)
  assert(contact > 45)
  g.sunDir.x *= -1
  update()
  assert(sample(9, 2.5) > 210)
  assert.equal(sample(-9, 0), 0)
  g.sunDir.y = -0.1
  update()
  assert.equal(sample(9, 2.5), 0)
  assert.equal(sample(5.36, 0, 0), contact)
  cluster.remove(item)
}
// On the phone path, fronds should change only the directional layer.
// Keep the same texture and skip the whole projection on a cached frame.
function checkCanopy(garden) {
  const { g, cluster, update } = lightRig(garden)
  update()
  const map = g.terrain.sand.uScatterShade.value
  const version = map.version,
    pixels = map.image.data,
    day = pixels.slice()
  update()
  assert.equal(map.version, version)
  g.rig.sun.castShadow = true
  g.terrain.surface.time++
  update()
  let strokes = 0
  for (let i = 0; i < pixels.length; i++)
    if (pixels[i] !== day[i]) {
      assert.equal(i % 4, 1)
      assert(day[i] > pixels[i])
      strokes++
    }
  assert(strokes > 200)
  g.rig.sun.castShadow = false
  g.terrain.surface.time++
  update()
  assert.deepEqual(pixels, day)
  g.sunDir.y = -0.1
  update()
  for (let i = 0; i < pixels.length; i += 4) {
    assert.equal(pixels[i + 1], 0)
    assert.equal(pixels[i], day[i])
  }
  assert.equal(g.terrain.sand.uScatterShade.value, map)
  cluster.remove(garden)
}
// Both tower variants keep the same two solid volumes and discovery ID.
// At the reserve only the rail pickets and access hardware should disappear.
{
  const loc = { id: 'watchtower', ...pos }
  const post = site(loc, () => 12, material, palms, true, shapes, 'lahbab')
  const [pad, core] = shapes(loc.id)
  assert.equal(post.name, loc.id)
  assert.equal(post.children.length, 3)
  const [base, shaft, roof] = post.userData.sunShapes
  assert(Math.abs(base[2] - pad.r) < 0.06)
  assert.equal(base[3], pad.y + pad.hy)
  assert(Math.abs(shaft[2] - core.r) < 0.05)
  assert(Math.abs(roof[3] - (core.y + core.hy)) < 0.1)
  let bytes = 0,
    triangles = 0,
    buried = 0,
    door = 0
  const v = new T.Vector3()
  for (const { geometry: g } of post.children) {
    for (const attr of [g.index, ...Object.values(g.attributes)])
      bytes += attr.array.byteLength
    const { position, normal } = g.attributes
    triangles += g.index.count / 3
    assert(g.index.array.every((idx) => idx < position.count))
    for (let i = 0; i < position.count; i++) {
      assert(v.fromBufferAttribute(normal, i).lengthSq() > 0.99)
      v.fromBufferAttribute(position, i)
      assert(post.userData.landmarkBounds.containsPoint(v))
      const radius = Math.hypot(v.x - pos.x, v.z - pos.z)
      const y = v.y - 12
      if (y < 0 && Math.abs(radius - pad.r) < 0.05) buried++
      if (y < 1.3) assert(radius < pad.r + 0.05)
      if (y > 2.4 && y < 14) assert(radius < core.r + 0.98)
      if (y > 2 && y < 4 && v.z > pos.z + core.r) door++
    }
  }
  assert(buried >= 36 && door > 0)
  assert(bytes < 260 * 1024 && triangles < 6300)
  const fittings = post.getObjectByName('Fittings')
  post.chooseDetail(new T.Vector3(900, 0, 0))
  assert(!fittings.visible)
  assert.equal(post.children.filter((o) => o.visible).length, 2)
  post.chooseDetail(post.userData.landmarkBounds.center)
  assert(fittings.visible)
  checkWallShadow(post)
}
const variants = {
  famousdune: ['fossilrock', 'badayer', 'lahbab'],
  majlis: ['lahbab'],
  watchtower: ['lahbab'],
  pylons: ['lahbab'],
  oasis: ['badayer'],
}
let bytes = 0
for (const id of [
  'falaj',
  'tomb',
  'fossilbed',
  'watchtower',
  'teastand',
  'majlis',
  'coffeehearth',
  'cameltrack',
  'falconry',
  'famousdune',
  'ghaf',
  'oasis',
  'oilwell',
  'pylons',
]) {
  // Check each regional variant. The licence, attribution and actual
  // photograph must stay with the site when the label changes language.
  const credits = { credit: 'photographer', license: 'CC BY', photo: id }
  const entry = Object.freeze({ id, info: Object.freeze(credits) })
  const texts = new Set()
  for (const region of ['liwa', ...(variants[id] || [])]) {
    const localized = discoveryInfo(entry, region)
    const { title, body, photoAlt, ...source } = localized.info
    assert.deepEqual(source, credits)
    for (const text of [title, body, photoAlt])
      assert.match(text, /\p{Script=Arabic}/u, id + ' ' + region)
    assert(!texts.has(body), id + ' ' + region)
    texts.add(body)
  }
  const initial = bytes
  const group = site({ id, ...pos }, ground, material, palms, true, shapes)
  assert.equal(group.name, id)
  const { landmarkBounds: b, sunShapes } = group.userData
  assert(b.radius > 0 && b.radius < 130, id)
  assert(
    sunShapes.length &&
      sunShapes.every(
        (a) =>
          a.length === 7 &&
          a.every(Number.isFinite) &&
          a[2] > 0 &&
          a[3] >= a[4],
      ),
    id,
  )
  let triangles = 0
  assert(group.children.length && group.children.length <= 8, id)
  group.updateMatrixWorld(true)
  group.traverse((o) => {
    if (!o.isMesh) return
    if (o.userData.finish === 'cloth') {
      const map = o.material.map
      assert.equal(
        map.anisotropy,
        1,
        'constant UVs must sample the white swatch reliably',
      )
      assert.equal(map.minFilter, T.LinearMipmapLinearFilter)
    }
    const g = o.geometry
    const count = g.attributes.position.count
    assert(g.index?.array.every((i) => i < count) ?? true, id)
    for (const attr of Object.values(g.attributes)) {
      assert.equal(attr.count, count, id)
      assert(attr.array.every(Number.isFinite), id)
      bytes += attr.array.byteLength
    }
    bytes += g.index?.array.byteLength ?? 0
    triangles += (g.index?.count ?? count) / 3
    const p = g.attributes.position
    // Every stone triangle must clear the trunks at their original
    // contact positions. Project onto the horizontal plane, including
    // stones seated below ground and the full thickness of each cap.
    if (id === 'oasis' && o.name === 'Windworn limestone') {
      const tri = new T.Triangle()
      const near = new T.Vector3()
      const roots = palms.map(
        ({ x, z }) => new T.Vector3(pos.x + x, 0, pos.z + z),
      )
      for (let j = 0; j < g.index.count; j += 3) {
        tri.setFromAttributeAndIndices(
          p,
          g.index.getX(j),
          g.index.getX(j + 1),
          g.index.getX(j + 2),
        )
        tri.a.y = tri.b.y = tri.c.y = 0
        if (tri.getArea() < 1e-7) continue
        for (const root of roots) {
          tri.closestPointToPoint(root, near)
          assert(
            near.distanceTo(root) > 0.37,
            'Oasis masonry intersecting a palm',
          )
        }
      }
    }
    const v = new T.Vector3()
    for (let i = 0; i < count; i++)
      assert(
        b.containsPoint(
          v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld),
        ),
        id,
      )
  })
  assert(triangles > 200 && triangles < 25000, id + ' ' + triangles)
  if (id === 'ghaf') {
    const tree = group.getObjectByName('Ghaf bark').geometry
    const crown = group.getObjectByName('Pinnate foliage')
    const leaves = crown.geometry
    assert.equal(group.children.length, 2)
    assert(bytes - initial < 748 * 1024)
    // The root flare is buried all the way around. Each intermediate
    // cross section shares the same vertices with both neighbours.
    const p = tree.attributes.position
    const floor = floorOf({ groundAt: ground })
    const sides = 32
    const count = new Uint8Array(sides * 11)
    for (const k of tree.index.array) if (k < count.length) count[k]++
    for (let j = 0; j < sides; j++) {
      assert(p.getY(j) < floor(p.getX(j), p.getZ(j)) - 0.28)
      for (let k = j + sides; k < 10 * sides; k += sides) {
        assert.equal(count[k], 6)
        assert(p.getY(k) > p.getY(k - sides))
      }
    }
    const map = crown.material.map.image
    let covered = 0
    for (let i = 3; i < map.data.length; i += 4) covered += map.data[i]
    assert(covered / (255 * map.width * map.height) > crown.material.alphaTest)
    const uv = leaves.attributes.uv
    for (let i = 0; i < uv.count; i++) {
      assert(Math.abs(uv.getX(i) - (i % 3) / 2) < 0.00001)
      assert(Math.abs(uv.getY(i) - Math.floor((i % 9) / 3) / 2) < 0.00001)
    }
    const range = leaves.drawRange
    const eye = b.center.clone()
    const select = (d, focal = 400) => {
      eye.x = b.center.x + b.radius + d
      group.chooseDetail(eye, focal)
      return (tree.index.count + range.count) / 3
    }
    const near = select(0)
    const distant = select(75)
    assert(near < 18520 && distant < near * 0.43)
    assert.equal(range.start + range.count, leaves.index.count)
    // One folded spray becomes one quad at precisely the same corners.
    for (let i = range.start, k = 0; i < leaves.index.count; i += 6, k += 9)
      assert.deepEqual(Array.from(leaves.index.array.subarray(i, i + 6)), [
        k,
        k + 6,
        k + 8,
        k,
        k + 8,
        k + 2,
      ])
    assert.equal(select(65), distant)
    assert.equal(select(59), near)
    assert.equal(select(65), near)
    assert.equal(select(75, 900), near)
    assert.equal(range.start, 0)
  }
  if (id === 'watchtower') {
    checkWallShadow(group)
    assert(bytes - initial < 685 * 1024 && triangles < 21000)
    const stone = group.getObjectByName('Windworn limestone').geometry
    const { normal } = stone.attributes
    const n = new T.Vector3()
    for (let i = 0; i < normal.count; i++)
      assert(n.fromBufferAttribute(normal, i).lengthSq() > 0.99)
  }
  if (id === 'oasis') {
    assert(triangles < 15000 && bytes - initial < 620 * 1024)
    assert.equal(group.children.length, 6)
    const paths = group.userData.sunFronds
    assert.equal(paths.length, 9 * 16 * palms.length)
    assert(paths.every(Number.isFinite))
    checkCanopy(group)
    const water = group.getObjectByName('Oasis pool')
    assert(!water.castShadow)
    const p = water.geometry.attributes.position
    for (let i = 1; i < p.count; i++) assert.equal(p.getY(i), p.getY(0))
    assert(!group.getObjectByName('Structures').geometry.attributes.uv)
    const { position, normal } =
      group.getObjectByName('Palm fibre').geometry.attributes
    assert.equal(position.count, 12 * 12 * palms.length)
    // The UV wrap on every course shares both endpoints and normal.
    const v = new T.Vector3(),
      w = new T.Vector3()
    for (let i = 0; i < position.count; i += 12)
      for (const a of [position, normal]) {
        assert(
          v.fromBufferAttribute(a, i).equals(w.fromBufferAttribute(a, i + 11)),
        )
      }
    const floor = floorOf({ groundAt: ground })
    for (let i = 0; i < palms.length; i++) {
      const { x, z } = palms[i]
      const y = floor(x + pos.x, z + pos.z)
      assert(
        position.getY(i * 144) < y - 0.3 && position.getY(i * 144 + 12) > y,
      )
    }
  }
  const installation = id === 'pylons' || id === 'oilwell'
  if (installation) {
    assert(
      bytes - initial < 540 * 1024,
      id + ' exceeds its geometry memory budget',
    )
    assert(group.children.every((m) => m.material.map?.image.width === 128))
    for (const m of group.children) {
      const center = m.geometry.boundingSphere.center
      group.chooseDetail(center)
      assert(m.visible)
    }
    assert(
      triangles < (id === 'oilwell' ? 10808 : 12840),
      id + ' exceeds original triangle budget',
    )
    assert.equal(new Set(group.children.map((m) => m.material)).size, 1)
    group.chooseDetail(new T.Vector3(1000, 10, 1000))
    group.chooseDetail(b.center)
  }
  if (id === 'pylons') {
    const geo = group.getObjectByName('Transmission line').geometry
    const { index, boundingSphere, drawRange } = geo
    const { radius, center } = boundingSphere
    // Include the dormant tiers. The new site must fit in the original
    // allocation even when the player is standing under a tower.
    assert(bytes - initial <= 507462)
    const view = (distance, focal = 300) => {
      const eye = center.clone()
      eye.x += radius + distance
      group.chooseDetail(eye, focal)
      assert.equal(geo.index, index)
      assert.equal(index.version, 0)
      assert(drawRange.start + drawRange.count <= index.count)
      return drawRange.count / 3
    }
    const close = view(0)
    assert(close > 5900 && close < 6272)
    assert.equal(view(86), close)
    const middle = view(121)
    assert(middle > 0 && middle < 400)
    assert.equal(drawRange.start, close * 3)
    assert.equal(view(86), middle)
    assert.equal(view(165), middle)
    const distant = view(240)
    assert(distant > 0 && distant < middle)
    assert.equal(drawRange.start, close * 3)
    assert.equal(view(165), distant)
    assert.equal(view(121), middle)
    assert.equal(view(121, 890), close)
    assert.equal(drawRange.start, 0)
    group.chooseDetail(b.center)
  }
  if (id === 'famousdune') {
    // Sample still and animated frames in different regional winds.
    // Stays, footings and pole vertices must never move with the cloth.
    const m = group.children.find((o) => o.name === 'Structures')
    const { position: p, normal: n } = m.geometry.attributes
    const before = p.array.slice()
    const cols = 17,
      rows = 4,
      vertices = cols * rows * 3
    const wind = new T.Vector2()
    const sand = { uWind: { value: wind }, uSandTime: { value: 0 } }
    const point = new T.Vector3(),
      last = new T.Vector3()
    for (let frame = 0; frame < 40; frame++) {
      const a = Math.floor(frame / 10) * 1.4
      wind.set(Math.cos(a), -Math.sin(a))
      sand.uSandTime.value = frame / 12
      group.waveFlags(b.center, sand)
      for (let i = 0; i < vertices; i++) {
        assert.ok(Math.abs(point.fromBufferAttribute(n, i).length() - 1) < 1e-5)
        point.fromBufferAttribute(p, i)
        assert.ok(b.containsPoint(point))
        if (i % cols === 0) {
          assert.equal(point.x, before[3 * i])
          assert.equal(point.y, before[3 * i + 1])
          assert.equal(point.z, before[3 * i + 2])
        } else {
          const length = i < cols * rows ? 2.04 : 1.82
          assert.ok(
            Math.abs(point.distanceTo(last) - length / (cols - 1)) < 0.0001,
          )
          assert.ok(
            (point.x - last.x) * wind.x + (point.z - last.z) * wind.y > 0,
          )
        }
        last.copy(point)
      }
    }
    assert.deepEqual(
      p.array.subarray(vertices * 3),
      before.subarray(vertices * 3),
    )
    assert.deepEqual(p.updateRanges, [{ start: 0, count: vertices * 3 }])
    const version = p.version
    group.waveFlags(b.center, sand)
    sand.uSandTime.value++
    group.waveFlags(new T.Vector3(999, 0, 0), sand)
    assert.equal(p.version, version)
    assert.equal(group.children.length, 2)
  }
  const before = group.children.map((o) => o.visible)
  group.chooseDetail?.(new T.Vector3(1000, 10, 1000))
  if (id === 'watchtower' || installation)
    assert.equal(group.children.filter((o) => o.visible).length, 1)
  group.chooseDetail?.(b.center)
  assert.deepEqual(
    group.children.map((o) => o.visible),
    before,
    id,
  )
}
assert(bytes < 8 * 1024 ** 2, 'site geometry ' + bytes)
assert.equal(site({ id: 'ghaf', ...pos }, ground, material, palms, false), null)
// On an inclined slip face the four pads sit at different levels.
// The live layout and the collider survey use exactly this triangulated floor.
for (const slope of [-0.68, 0, 0.67]) {
  const floor = floorOf({
    groundAt: (x, z) => slope * x + 0.12 * z + 2 * Math.sin(0.23 * z),
  })
  const p = planIndustrial({ id: 'pylons', ...pos }, floor, shapes('pylons'))
  assert.equal(p.length, 5)
  for (const [i, s] of p.entries()) {
    const { feet, f } = s
    assert.equal(feet.length, 4)
    assert.ok(s.hull.every(Number.isFinite))
    for (const foot of feet)
      for (const a of [-0.35, 0, 0.35])
        for (const b of [-0.35, 0, 0.35]) {
          const height = f.ground(foot.x + a, foot.z + b)
          assert.ok(height < foot.top && height > foot.bottom)
        }
    if (!i) continue
    const prev = p[i - 1]
    for (const sign of [-1, 1])
      for (const [offset, h] of circuits) {
        const a = prev.f(sign * offset, prev.rise + h - 1, 0),
          b = f(sign * offset, s.rise + h - 1, 0)
        assert.ok(Math.abs(Math.hypot(a[0] - b[0], a[2] - b[2]) - 34) < 1e-6)
        const q = prev.f(sign * offset, 0, 34)
        assert.ok(
          Math.hypot(q[0] - b[0], q[2] - b[2]) < 1e-6,
          'Conductor does not meet insulator',
        )
        for (let j = 0; j <= 170; j++) {
          const t = j / 170
          const height = a[1] + t * (b[1] - a[1]) - droop(t)
          assert.ok(
            height - floor(a[0] + t * (b[0] - a[0]), a[2] + t * (b[2] - a[2])) >
              6,
          )
        }
      }
  }
}
// The fixed collision layout has two parallel walls and three circular
// shafts. Check the actual stone faces on an incline, including the
// former wall intersections inside each bore.
for (const region of ['liwa', 'fossilrock']) {
  const slope = (x, z) => 0.036 * x - 0.04 * z
  const origin = region === 'liwa' ? { x: -600, z: -170 } : { x: 620, z: -430 }
  const falaj = site(
    { id: 'falaj', ...origin },
    slope,
    material,
    palms,
    true,
    shapes,
    region,
  )
  const stone = falaj.getObjectByName('Windworn limestone')
  const buried = region === 'fossilrock'
  let cost = 0,
    faces = 0
  assert.equal(falaj.children.length, 3)
  for (const { geometry: g } of falaj.children) {
    faces += g.index.count / 3
    for (const a of [g.index, ...Object.values(g.attributes)])
      cost += a.array.byteLength
  }
  assert(faces < 9495 && cost < 559470, region + ' ' + faces + ' ' + cost)
  const c = Math.cos(0.5),
    s = Math.sin(0.5)
  const ray = new T.Raycaster()
  ray.ray.direction.set(0, -1, 0)
  for (const z of [-9.2, -1.5, 6.4]) {
    const x0 = origin.x + s * z,
      z0 = origin.z + c * z
    const height = ((z === 6.4 ? 3 : 4) - Number(buried)) * 0.236
    assert(
      falaj.userData.sunShapes.some(
        ([x, z, r, h]) =>
          r > 1.6 &&
          Math.hypot(x - x0, z - z0) < 0.001 &&
          Math.abs(h - height) < 0.001,
      ),
    )
    const base = slope(x0, z0)
    const surface = (u, v) => {
      ray.ray.origin.set(x0 + c * u + s * v, base + 4, z0 - s * u + c * v)
      return ray.intersectObject(stone, false)[0]?.point.y - base
    }
    for (let i = 0; i < 61; i++) {
      const a = (i * 2 * Math.PI) / 61
      const lip = surface(1.4 * Math.cos(a), 1.4 * Math.sin(a))
      assert(
        Math.abs(lip - height) < 0.065,
        'Open masonry joint ' + region + ' ' + z + ' ' + i,
      )
    }
    if (!buried) {
      for (const x of [-0.78, 0, 0.78])
        for (const dz of [-0.42, 0, 0.42])
          assert(rayThroughBore(x, dz), 'Blocked falaj shaft')
      function rayThroughBore(x, dz) {
        const y = surface(x, dz)
        // The loose fill is in the untextured batch. Check that the
        // ray clears the masonry and reaches the floor of the shaft.
        if (Number.isFinite(y)) return false
        const lining = falaj.getObjectByName('Structures')
        return ray
          .intersectObject(lining, false)
          .some((hit) => hit.point.y - base < 0.16)
      }
    }
  }
  const timber = falaj.getObjectByName('Palm fibre').geometry
  timber.computeBoundingBox()
  assert.equal(
    timber.boundingBox.max.y > slope(origin.x, origin.z) + 2,
    !buried,
  )
}
{
  const scene = new T.Scene()
  assert.deepEqual(outcropSamples(scene), [])
  const field = new T.Group()
  field.name = 'Desert fieldwork'
  field.visible = false
  const geo = new T.BoxGeometry()
  const wall = new T.MeshStandardMaterial()
  wall.userData.fieldSurface = 'wall'
  const cliff = new T.Mesh(geo, wall)
  const near = new T.InstancedMesh(geo, wall, 8)
  const far = (near.distantBatch = new T.InstancedMesh(geo, wall, 8))
  far.count = 0
  far.visible = false
  const scatter = new T.Mesh(geo, new T.MeshStandardMaterial())
  const local = new T.Group().add(near, far, cliff, cliff.clone())
  scene.add(field.add(scatter, local))
  const parent = local.children.slice()
  assert.deepEqual(outcropSamples(scene), [cliff, far])
  assert.deepEqual(local.children, parent)
  assert.equal(far.parent, local)
  assert.equal(far.count, 0)
  assert.equal(far.visible, false)
  assert.equal(field.visible, false)
  local.remove(near, far)
  assert.deepEqual(outcropSamples(scene), [cliff])
  field.clear()
  assert.deepEqual(outcropSamples(scene), [])
}
const [a, b] = discoveries(
  [0, 91].map((x) => ({ x, z: 0, rot: 0, kind: 'tyre' })),
  ground,
).children
assert.equal(a.children[0].geometry, b.children[0].geometry)
for (const part of a.children) {
  assert.equal(part.geometry.attributes.normal.itemSize, 4)
  assert.equal(part.geometry.attributes.color.itemSize, 4)
}
{
  const build = () =>
    site({ id: 'falaj', ...pos }, ground, material, palms, true, shapes)
  const area = new T.Group().add(build(), build(), a, b)
  const worldProps = new T.Group().add(area)
  const samples = [...scenerySamples({ worldProps })]
  assert.deepEqual(samples.map((m) => m.userData.finish).sort(), [
    'plain',
    'stone',
    'wood',
  ])
  for (const mesh of samples) assert.equal(mesh.parent, area.children[0])
  const trail = new T.Mesh(new T.BufferGeometry(), new T.ShaderMaterial())
  trail.material.uniforms.uColor = { value: new T.Color() }
  worldProps.add(trail)
  assert(!regionSamples({ worldProps }).includes(trail))
  trail.geometry.setAttribute('aAlpha', new T.Float32BufferAttribute([1], 1))
  const region = regionSamples({ worldProps })
  assert.equal(region.at(-1), trail)
  assert.equal(region.length, samples.length + 2)
  assert(![...scenerySamples({ worldProps })].includes(trail))
  assert.equal(trail.parent, worldProps)
  worldProps.remove(trail)
  const field = new T.Group()
  field.name = 'Desert fieldwork'
  const rock = new T.Mesh()
  const far = (rock.distantBatch = new T.Mesh())
  far.visible = false
  field.add(rock, far)
  const flock = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshStandardMaterial(),
    3,
  )
  flock.count = 0
  flock.visible = false
  const close = new T.InstancedMesh(new T.BoxGeometry(), flock.material, 3)
  close.distantRock = new T.BoxGeometry()
  close.count = 0
  close.visible = false
  const scene = new T.Scene().add(field, worldProps, flock, close)
  const children = scene.children
  const expected = [...samples, a.children.at(-1), far, rock, flock, close]
  const state = () =>
    expected.map((m) => [
      m.parent.id,
      m.visible,
      m.frustumCulled,
      m.geometry.drawRange.count,
    ])
  const saved = state()
  area.children[0].visible = false
  for (const fail of [false, true]) {
    const draw = () => {
      const visible = []
      scene.traverseVisible((o) => visible.push(o))
      for (const mesh of expected) {
        assert(visible.includes(mesh))
        assert(!mesh.frustumCulled)
        assert.equal(
          mesh.geometry.drawRange.count,
          mesh === rock ? Infinity : 0,
        )
      }
      assert(!area.children[0].visible)
      if (fail) throw Error('Compilation aborted')
      return 'ready'
    }
    const game = {
      rig: { scene },
      worldProps,
      birds: { mesh: flock },
      scatter: { meshes: { rock: close } },
    }
    if (fail) assert.throws(() => prepareScenery(game, draw), /aborted/)
    else assert.equal(prepareScenery(game, draw), 'ready')
    assert.equal(scene.children, children)
    assert.equal(flock.count, 0)
    assert.equal(close.count, 0)
    assert.deepEqual(state(), saved)
  }
  area.children[0].visible = true
  assert.equal([...scenerySamples({ worldProps, lap: true })].length, 0)
  area.visible = false
  assert.equal([...scenerySamples({ worldProps })].length, 0)
}
b.chooseDetail(a.position, 320)
assert(b.children.at(-1).visible && !a.children.at(-1).visible)
b.chooseDetail(b.position, 320)
assert(b.children[0].visible && !b.children.at(-1).visible)

const mesh = new T.InstancedMesh(
  new T.IcosahedronGeometry(1, 3),
  material(0xeeeeee),
  5,
)
mesh.geometry.computeBoundingSphere()
mesh.distantRock = new T.IcosahedronGeometry(1, 0)
mesh.setMatrixAt(3, new T.Matrix4().makeTranslation(11, 0, 200))
const pool = stonePool(mesh)
const group = new T.Group()
group.add(mesh, pool.far)
const original = mesh.instanceMatrix.array.slice()
pool.begin()
assert.equal(pool.select(0, 8 ** 2, 0.01, 320), false)
assert.equal(pool.select(3, 200 ** 2, 1, 320), true)
assert.equal(pool.select(1, 80 ** 2, 16, 320), false)
pool.submit()
assert.equal(pool.far.count, 1)
assert.equal(pool.far.instanceMatrix.array[12], 11)
assert.equal(pool.far.visible, true)
assert.deepEqual(mesh.instanceMatrix.array, original)
const matrix = pool.far.instanceMatrix
uploadPrefix(matrix, 3)
uploadPrefix(matrix, 1)
assert.deepEqual(matrix.updateRanges, [{ start: 0, count: 16 }])
pool.restore()
assert.equal(pool.far.visible, false)
assert.equal(pool.far.count, 0)
mesh.geometry.dispose()
assert.equal(pool.far.parent, null)
console.log(
  'Landmark geometry, shadow data, slope fitting, discovery and scatter LOD passed',
)
