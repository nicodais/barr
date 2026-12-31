import { irrigated } from './garden-layout.js'
import { uploadPrefix } from './scatter-lod.js'
import { behindDune } from './dune-sight.js'
import { disturb } from './disturb.js'
import { limited, mobile, wallMap, resizeMap } from './performance.js'
import { fieldMaterial, weatherBase } from './finishes.js'
import { replaceScatter, falcon, coat } from './habitat.js'
import * as T from 'three/webgpu'
import {
  footing,
  onServicePad,
  servicePads,
  interior,
  groundRevision,
} from './footing.js'
import { label } from './parts.js'
import { landscapeKit } from './landscape-kit.js'
import { canyon } from './geology.js'
import { duneGrass } from './dune-grass.js'
import { desertShrub } from './desert-shrubs.js'
import { plantScale } from './plant-view.js'

const Y = new T.Vector3(0, 1, 0)
const item = new T.Object3D(),
  n = new T.Vector3()
const tau = Math.PI * 2
const hash = (x, z, seed = 0) => {
  let h =
    Math.imul(x | 0, 0x5bd1e995) ^
    Math.imul(z | 0, 0x27d4eb2d) ^
    Math.imul(seed | 0, 0x9e3779b9)
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
const at = (key) => window.shamalAsset('/field/' + key)
const keys = [
  'crag',
  'bluff',
  'shale',
  'scree',
  'grass',
  'seed',
  'thorn',
  'brush',
]
const albedo = { scree: 'shale' }
const blades = (k) => k === 'grass' || k === 'seed'
const plant = (k) => k === 'brush' || k === 'thorn' || blades(k)
const grassDepth = 0.08,
  shrubDepth = 0.083
export async function fieldAssets() {
  const loader = new T.TextureLoader()
  const tex = {}
  const info = {}
  const [kit] = await Promise.all([
    landscapeKit(info),
    loader.loadAsync(at('ravines.webp')).then((map) => {
      resizeMap(map, limited ? 768 : mobile ? 1024 : 1536)
      map.wrapS = T.RepeatWrapping
      map.anisotropy = 2
      tex.ravines = map
    }),
    ...['normal', 'color'].map(async (key) => {
      const t = await wallMap(loader, key)
      t.wrapS = t.wrapT = T.RepeatWrapping
      if (key === 'color') t.colorSpace = T.SRGBColorSpace
      t.anisotropy = 4
      tex[key] = t
    }),
    loader.loadAsync(at('shale.webp')).then((t) => {
      resizeMap(t, limited ? 256 : 512)
      t.colorSpace = T.SRGBColorSpace
      t.wrapS = t.wrapT = T.RepeatWrapping
      t.anisotropy = 4
      tex.shale = t
    }),
  ])
  return { kit, tex, source: info.fieldSource }
}
async function library(g, assets) {
  const { kit, tex, source } = await assets
  g.rig.ridges.uniforms.uRavines = { value: tex.ravines }
  g.fieldSource = source
  const geo = {},
    far = {}
  for (const k of ['shale', 'scree']) {
    far[k] = kit[k + '-far']
    weatherBase(far[k])
  }
  for (const k of keys)
    geo[k] = blades(k)
      ? duneGrass(k === 'seed')
      : plant(k)
        ? desertShrub(k === 'thorn')
        : kit[k]
  const result = {
    talus: kit.talus,
    wallMap: tex.color,
    wallNormal: tex.normal,
  }
  for (const k of keys) {
    if (k === 'crag' || k === 'bluff') {
      result[k] = { geometry: geo[k] }
      continue
    }
    const leaf = plant(k),
      material = new T.MeshStandardMaterial({
        map: tex[albedo[k] || k] ?? null,
        vertexColors: true,
        roughness: leaf ? 0.95 : 0.89,
        metalness: 0,
        side: leaf ? T.DoubleSide : T.FrontSide,
      })
    if (!leaf) weatherBase(geo[k])
    fieldMaterial(g, material, k)
    result[k] = { geometry: geo[k], material, far: far[k] }
  }
  const texture = label(128, 128, (c) => {
    const ink = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    ink.addColorStop(0, 'rgba(43,17,11,.85)')
    ink.addColorStop(0.39, 'rgba(55,23,11,.51)')
    ink.addColorStop(1, 'rgba(44,20,17,0)')
    c.fillStyle = ink
    c.fillRect(0, 0, 128, 128)
  })
  result.contact = {
    geometry: new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    material: new T.MeshBasicMaterial({
      map: texture,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  }
  return result
}
function batch(parent, source, cap, name) {
  const m = new T.InstancedMesh(source.geometry, source.material, cap)
  m.name = name
  m.receiveShadow = true
  m.castShadow = name !== 'contact'
  m.count = 0
  m.frustumCulled = false
  m.instanceMatrix.setUsage(T.DynamicDrawUsage)
  m.setColorAt(0, new T.Color())
  m.instanceColor.setUsage(T.DynamicDrawUsage)
  parent.add(m)
  return m
}
const shade = new T.Color()
function write(m, mat, color, value = 1) {
  if (m.count >= m.instanceMatrix.count) return
  m.setMatrixAt(m.count, mat)
  m.setColorAt(m.count, shade.set(color).multiplyScalar(value))
  m.count++
}
function upload(m) {
  m.visible = !!m.count
  if (m.count) {
    uploadPrefix(m.instanceMatrix, m.count)
    uploadPrefix(m.instanceColor, m.count)
  }
}
function seedObject(g, x, z, size, angle, sink, shape, align) {
  const ground = footing(g, x, z, n)
  item.position.set(x, ground - size * sink, z)
  item.quaternion.identity()
  if (align) item.quaternion.setFromUnitVectors(Y, n)
  item.rotateY(angle)
  item.scale.set(size, size * shape, size)
  item.updateMatrix()
  return ground
}
function groundCover(g, group, lib) {
  const pools = {},
    rootScale = new T.Vector3(0.77, 1, 0.77),
    fadeScale = new T.Vector3(),
    bounds = new T.Sphere(),
    planes = new T.Frustum(),
    pv = new T.Matrix4()
  for (const [key, cap] of Object.entries({
    shale: 320,
    scree: 390,
    brush: 48,
    thorn: 50,
    grass: 600,
    seed: 560,
    contact: 630,
  }))
    pools[key] = batch(group, lib[key], cap, key)
  for (const key of ['shale', 'scree']) {
    const source = lib[key]
    pools[key + 'Far'] = batch(
      group,
      { material: source.material, geometry: source.far },
      pools[key].instanceMatrix.count,
      key + ' · distance',
    )
  }
  const activePools = Object.values(pools)
  let pads = servicePads(g.regionPois())
  const cache = new Map(),
    colorRock = [0xfbe4ce, 0xffecdb, 0xffedda, 0xe8dbce],
    colorBush = [0xfadca7, 0xf5e7bd, 0xe6d9bd, 0xe1d5a8]
  const cell = (a, b, course, region) => {
    const key = (a + 2000) * 4096 + b
    const entry = cache.get(key)
    if (entry) {
      if (!entry.length || entry.revision === g.terrain.revision) return entry
      entry.revision = g.terrain.revision
      if (
        entry.every(
          (o) =>
            o.version ===
            groundRevision(g.terrain.chunks.get(o.tile), o.inside),
        )
      )
        return entry
    }
    const list = []
    list.revision = g.terrain.revision
    cache.set(key, list)
    const h = (i) => hash(a, b, i + 961)
    const x = (a + h(0)) * 6,
      z = (b + h(1)) * 6
    if (
      window.Desert.expedition &&
      Math.abs(window.Desert.expedition.side(x, z)) <
        window.Desert.expedition.width + 8
    )
      return list
    if (window.Desert.wadi && Math.abs(window.Desert.wadi.side(x, z)) < 11.5)
      return list
    let density =
      region === 'fossilrock'
        ? 0.83
        : region === 'lahbab'
          ? 0.55
          : region === 'badayer'
            ? 0.38
            : 0.29
    if (course) {
      const q = course.locate(x, z)
      if (q) {
        const edge = Math.abs(q.d)
        if (
          edge < 15.3 ||
          (edge < 32 && Math.min(q.s, course.length - q.s) < 43)
        )
          return list
        density = edge < 27 ? 0.86 : density
      }
    }
    if (h(2) > density) return list
    const add = (type, X, Z, width, buried, ratio, i) => {
      const pool = g.waterline
      if (pool && irrigated(pool, X, Z)) return
      if (pads.length && onServicePad(pads, X, Z, width)) return
      const ground = seedObject(
        g,
        X,
        Z,
        width,
        tau * h(i + 60),
        buried,
        ratio,
        true,
      )
      const leaf = plant(type)
      const hue = (leaf ? colorBush : colorRock)[Math.floor(h(i + 35) * 4)]
      const tile = Math.floor(X / 128) + ',' + Math.floor(Z / 128)
      const inside = interior(X, Z)
      list.push({
        tile,
        inside,
        width,
        distant: false,
        version: groundRevision(g.terrain.chunks.get(tile), inside),
        type,
        mat: item.matrix.clone(),
        hue,
        gain: 0.89 + 0.22 * h(i + 3),
        limit: width < 0.16 ? 26 : width < 0.42 ? 43 : width < 0.9 ? 66 : 115,
      })
      if (width > 0.15 && !leaf) {
        item.position.y = ground + 0.006
        item.scale.setScalar(width * 1.4)
        item.updateMatrix()
        list[list.length - 1].shadow = item.matrix.clone()
      }
    }
    if (h(8) < 0.57) {
      const factor = 0.25 + h(4) * 0.67
      for (let i = 0; i < 2 + Math.floor(h(5) * 6); i++) {
        let t = i * 5 + 160
        add(
          h(t + 4) > 0.53 ? 'shale' : 'scree',
          x + (h(t) - 0.5) * 3,
          z + (h(t + 1) - 0.5) * 3,
          factor * (0.095 + 0.28 * h(t + 2)),
          0.12,
          0.84 + h(t) * 0.4,
          t,
        )
      }
      if (h(9) > 0.64) add('shale', x, z, 0.36 + 0.44 * h(11), 0.17, 0.95, 22)
    } else {
      let w = 0.51 + h(10) * 0.84
      if (h(15) < 0.41)
        add(h(6) > 0.36 ? 'thorn' : 'brush', x, z, w, shrubDepth, 0.81, 32)
      for (let i = 0; i < 4 + Math.round(h(12) * 6); i++) {
        const t = i * 6 + 83,
          r = h(t) * 1.46,
          phi = i * 2.405
        add(
          i % 2 ? 'grass' : 'seed',
          x + r * Math.cos(phi),
          z + r * Math.sin(phi),
          w * (0.205 + h(t + 2) * 0.41),
          grassDepth,
          0.95,
          t,
        )
      }
    }
    return list
  }
  // Physics queries the same small set of seeded cells whichever way the
  // chase camera faces. Do not use the culled draw buffer for contacts.
  g.visitCover = (x, z, visit) => {
    const i = Math.floor(x / 6),
      j = Math.floor(z / 6)
    for (let a = i - 1; a <= i + 1; a++)
      for (let b = j - 1; b <= j + 1; b++) {
        const nearby = cell(a, b, g.lap?.course, g.settings.region)
        for (let k = 0; k < nearby.length; k++) visit(nearby[k])
      }
  }
  return (course, region, reset) => {
    if (reset) {
      cache.clear()
      pads = servicePads(g.regionPois())
    }
    const c = g.chase.camera,
      eye = c.position
    const low = g.tier === 'low',
      range = low ? 11 : g.tier === 'medium' ? 14 : 18
    const focal =
      g.rig.renderer.domElement.height * 0.5 * c.projectionMatrix.elements[5]
    c.updateMatrixWorld()
    pv.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)
    planes.setFromProjectionMatrix(pv, c.coordinateSystem)
    const a = Math.floor(eye.x / 6),
      b = Math.floor(eye.z / 6)
    // Evict only distant cells. A full clear used to rebuild the visible
    // grass and stones all at once in a single frame during long drives.
    if (cache.size > (low ? 1100 : 2600)) {
      for (const key of cache.keys()) {
        const cx = Math.round(key / 4096)
        if (
          Math.abs(cx - 2000 - a) > range + 2 ||
          Math.abs(key - cx * 4096 - b) > range + 2
        )
          cache.delete(key)
      }
    }
    for (const m of activePools) m.count = 0
    for (let u = -range; u <= range; u++)
      for (let v = -range; v <= range; v++) {
        const d2 = (u * u + v * v) * 36
        if (d2 > range * range * 36) continue
        const x = a + u,
          z = b + v
        if (d2 > 500) {
          bounds.center.set(x * 6 + 3, eye.y, z * 6 + 3)
          bounds.radius = 8
          if (
            !planes.intersectsSphere(bounds) &&
            Math.abs(
              c.matrixWorld.elements[10] * v + c.matrixWorld.elements[8] * u,
            ) > 3
          )
            continue
        }
        for (const ent of cell(x, z, course, region)) {
          if (d2 > ent.limit * ent.limit) continue
          // A hillside can hide most of an otherwise visible 6 m cell.
          // Keep a safety margin for deflected plants and close shadows.
          bounds.center.setFromMatrixPosition(ent.mat)
          bounds.radius = 1.65 * ent.width + 0.65
          const distance = bounds.center.distanceToSquared(eye)
          const leaf = plant(ent.type)
          const tuft = blades(ent.type)
          const size2 = (focal * ent.width) ** 2
          const fade = leaf ? plantScale(size2, distance, tuft) : 1
          if (!fade) continue
          if (distance > (low ? 25 : 144) && !planes.intersectsSphere(bounds))
            continue
          if (
            distance > 1250 &&
            behindDune(g.terrain, eye, bounds.center, bounds.radius)
          )
            continue
          let key = ent.type
          if (key === 'shale' || key === 'scree') {
            const threshold = ent.distant ? 18 : 14
            ent.distant = size2 < distance * threshold ** 2
            if (ent.distant) key += 'Far'
          }
          const pool = pools[key],
            count = pool.count,
            contact = pools.contact,
            shadows = contact.count
          let model = ent.mat
          if (fade < 1)
            model = item.matrix.copy(ent.mat).scale(fadeScale.setScalar(fade))
          write(pool, model, ent.hue, ent.gain)
          if (ent.shadow && d2 < 1400) write(contact, ent.shadow, 0xffffff)
          // The coarse scatter atlas cannot resolve narrow stems.
          // Reuse the pebble batch and its slope tangent for nearby roots.
          if (
            distance < 16 * 16 &&
            ent.width > 0.23 &&
            leaf &&
            pool.count > count
          ) {
            const pad = item.matrix.copy(model).scale(rootScale)
            pad.elements[13] +=
              ent.width * (tuft ? grassDepth : shrubDepth) + 0.006
            write(contact, pad, 0xffffff)
          }
          if (d2 < 1600 && pool.count > count)
            disturb(
              g,
              pool.instanceMatrix.array,
              count * 16,
              leaf,
              contact.count > shadows ? contact.instanceMatrix.array : null,
              shadows * 16,
            )
        }
      }
    for (const m of activePools) {
      m.castShadow =
        !low && m !== pools.contact && m !== pools.grass && m !== pools.seed
      upload(m)
    }
    return mobile && !g.rig.renderer.shadowMap?.enabled ? planes : null
  }
}

export async function terrainAssets(g, sim, assets = fieldAssets()) {
  const lib = await library(g, assets)
  replaceScatter(g, lib)
  falcon(g.birds.mesh)
  coat(g.camels, true)
  coat(g.wildlife, false)
  const group = new T.Group()
  group.name = 'Desert fieldwork'
  g.rig.scene.add(group)
  const update = groundCover(g, group, lib)
  // Reuse the last visible instance lists on small camera moves. Physics
  // still visits all cells independently. Force a refresh on turns, LOD
  // changes, terrain edits, replay seeks and after two skipped draws.
  const eye = new T.Vector3(),
    facing = new T.Quaternion()
  let revision,
    tier,
    focal,
    skipped = 2
  let last = null,
    landscape = null,
    lastArea = null,
    oldCourse
  return () => {
    const course = g.lap?.course,
      region = g.settings.region
    const reset =
      last !== course || lastArea !== region || oldCourse !== g.courseScenery
    if (reset) {
      last = course
      lastArea = region
      oldCourse = g.courseScenery
      landscape?.dispose()
      landscape = canyon(
        g,
        sim,
        group,
        course,
        region,
        lib,
        hash,
        batch,
        write,
        upload,
      )
    }
    if (mobile && !g.photo.active && !g.highlights?.active) {
      const camera = g.chase.camera
      const zoom =
        g.rig.renderer.domElement.height * camera.projectionMatrix.elements[5]
      // On a straight run allow one frame's travel at 110 km/h. Keep
      // the smaller bound for the second skip and for a sliding car.
      const rolling =
        skipped === 0 && Math.abs(g.vehicle.telemetry.slipAngle) < 0.16
      if (
        !reset &&
        skipped < 2 &&
        revision === g.terrain.revision &&
        tier === g.tier &&
        Math.abs(focal - zoom) < (rolling ? 4 : 1.5) &&
        eye.distanceToSquared(camera.position) < (rolling ? 1.09 : 0.22) &&
        Math.abs(facing.dot(camera.quaternion)) >
          (rolling ? 0.999963 : 0.999988)
      ) {
        skipped++
        return
      }
      eye.copy(camera.position)
      facing.copy(camera.quaternion)
      focal = zoom
      revision = g.terrain.revision
      tier = g.tier
      skipped = 0
    } else skipped = 2
    const volume = update(course, region, reset)
    landscape.update(volume)
  }
}

export { hash as fieldHash }
