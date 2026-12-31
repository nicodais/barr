import { irrigated } from './garden-layout.js'
import { stonePool, uploadPrefix } from './scatter-lod.js'
import { contactView } from './contact-view.js'
import { terrainCut } from './terrain-cut.js'
import { behindDune } from './dune-sight.js'
import { compact } from './compact.js'
import { disturb } from './disturb.js'
import { plantScale } from './plant-view.js'
import { herdGround } from './herd-ground.js'
import { mobile } from './performance.js'
import {
  Vector3,
  Frustum,
  Matrix4,
  Sphere,
  DynamicDrawUsage,
  InstancedBufferAttribute,
} from 'three/webgpu'

// Fog is evaluated in view space. At night, sunrise, or in a sandstorm,
// reject an entire point of interest only once even its nearest point is
// beyond the opaque fog. Keep the landmark in simulation for discoveries.
export function fogCull(
  eye,
  direction,
  far,
  world,
  hidden,
  terrain,
  focal,
  frustum,
  night = 0,
) {
  if (!world) return
  const front = eye.dot(direction) + far + 1
  for (const area of world.children) {
    if (!area.visible) continue
    for (const landmark of area.children) {
      if (!landmark.visible) continue
      const b = landmark.userData.landmarkBounds || landmark.userData.findBounds
      if (!b) {
        landmark.chooseDetail?.(eye, focal)
        continue
      }
      if (
        b.center.dot(direction) - b.radius <= front &&
        (!frustum || frustum.intersectsSphere(b)) &&
        !behindDune(terrain, eye, b.center, b.radius)
      ) {
        landmark.chooseDetail?.(eye, focal)
        landmark.waveFlags?.(eye, terrain?.sand)
        landmark.firelight?.(terrain?.sand, night)
        continue
      }
      hidden.push(landmark)
      landmark.visible = false
    }
  }
}

// The simulation advances entire herds, each with two high-resolution meshes.
// Compact their transform and animation streams for rendering. Never reorder
// the underlying wildlife arrays, which are indexed by the collision system.
export function visibility(game) {
  const clip = mobile ? contactView(game.terrain?.surface?.mesh) : null
  const trim = mobile ? terrainCut(game.terrain) : null
  const sea = game.rig.scene.getObjectByName('Erg')
  const batches = [],
    hidden = [],
    forward = new Vector3()
  const frustum = new Frustum(),
    pv = new Matrix4(),
    bounds = new Sphere()
  const stream = (owner, key) => {
    const source = owner[key],
      packed = source.clone().setUsage(DynamicDrawUsage)
    return { owner, key, source, packed }
  }
  const groups = [
    game.scatter.group,
    game.dayTraffic.bodies.group,
    game.convoys.bodies.group,
  ]
  game.rig.scene.traverse((mesh) => {
    if (!mesh.isInstancedMesh) return
    const bird = !!mesh.geometry.attributes.aAlive
    const wildlife = !!mesh.geometry.attributes.aGait || bird
    if (!wildlife && !groups.includes(mesh.parent)) return
    const herd =
      !wildlife || bird
        ? null
        : mesh.parent === game.camels?.group
          ? game.camels
          : mesh.parent === game.wildlife?.group
            ? game.wildlife
            : null
    if (herd)
      mesh.geometry.setAttribute(
        'aGrade',
        new InstancedBufferAttribute(
          new Float32Array(2 * mesh.instanceMatrix.count),
          2,
        ),
      )
    const streams = [stream(mesh, 'instanceMatrix')]
    if (mesh.instanceColor) streams.push(stream(mesh, 'instanceColor'))
    for (const [key, a] of Object.entries(mesh.geometry.attributes)) {
      if (a.isInstancedBufferAttribute)
        streams.push(stream(mesh.geometry.attributes, key))
    }
    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere()
    const sphere = mesh.geometry.boundingSphere
    const radius = Math.max(3.6, sphere.center.length() + sphere.radius + 1)
    const original = mesh.geometry
    const scale = mesh.parent === game.camels?.group ? 1.7 : 1
    const stones =
      mobile && mesh.distantRock && streams.length === 1
        ? stonePool(mesh)
        : null
    const detail =
      wildlife && original.attributes.position.count > 1800
        ? animalDetail(original, streams, scale)
        : mesh.distantRock && !stones
          ? rockDetail(mesh, original)
          : null
    batches.push({
      herd,
      grades: herd && streams.find((s) => s.key === 'aGrade').packed,
      mesh,
      streams,
      stones,
      radius,
      wildlife,
      bird,
      original,
      detail,
      count: 0,
      shadow: false,
    })
  })
  for (const { mesh, stones } of batches) {
    if (stones) mesh.parent.add(stones.far)
    // Do this after setting up the mobile stone pools. White is a
    // constant multiplier and must never enter the compaction streams.
    if (
      game.rig.renderer?.isWebGLRenderer &&
      mesh.parent === game.scatter.group &&
      mesh.material.userData?.fieldSurface
    ) {
      surveyTint(mesh)
      if (stones) surveyTint(stones.far)
    }
  }
  const herds = game.camels?.coat ? herdGround(game) : null
  const apply = () => {
    const c = game.chase.camera
    c.updateMatrixWorld()
    const height = game.rig.renderer?.domElement?.height || 900
    game.view?.wheelDetail?.(c, height)
    const shadows = game.rig.renderer?.shadowMap?.enabled
    if (!shadows) game.view?.chaseFaces?.(c)
    const focal = height * 0.5 * c.projectionMatrix.elements[5]
    c.getWorldDirection(forward)
    const rocks = game.rig.ridges?.mesh
    const terrain = mobile ? game.terrain : null
    rocks?.geometry.userData.skyline?.(rocks, c, terrain)
    sea?.geometry.userData.skyline?.(sea, c, terrain)
    pv.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)
    frustum.setFromProjectionMatrix(pv, c.coordinateSystem)
    if (game.highlights?.active || game.photo?.active) game.bestTrail?.hide()
    // Offscreen casters still belong to a live shadow pass. Without
    // shadows a single bounds test can skip a whole landmark.
    fogCull(
      c.position,
      forward,
      game.rig.fog.far,
      game.worldProps,
      hidden,
      game.terrain,
      focal,
      mobile && !shadows ? frustum : null,
      game.timeOfDay?.state?.night,
    )
    if (trim) game.terrain.coveredTriangles = trim(shadows ? null : frustum)
    if (clip) game.terrain.culledContact = clip(shadows ? null : frustum)
    game.terrain?.distant?.submit?.(frustum)
    const wildlifeLimit = mobile
      ? game.tier === 'low'
        ? 110
        : game.tier === 'medium'
          ? 170
          : 260
      : game.tier === 'low'
        ? 185
        : game.tier === 'medium'
          ? 280
          : 390
    herds?.begin()
    for (const batch of batches) {
      const { mesh, streams, wildlife, radius, herd } = batch
      let limit =
        wildlife && !batch.bird ? wildlifeLimit : game.rig.fog.far + 30
      if (mobile && !wildlife && mesh.parent !== game.scatter.group)
        limit = Math.min(
          limit,
          game.tier === 'low' ? 165 : game.tier === 'medium' ? 220 : 310,
        )
      if (mesh.parent === game.scatter.group && game.tier === 'low') {
        const reach = {
          'Survey · gravel': 42,
          'Survey · grass': 57,
          'Survey · rock': 98,
          'Survey · bush': 104,
        }[mesh.name]
        if (reach) limit = Math.min(limit, reach)
      }
      const displaced =
        mesh.parent === game.scatter.group && mesh.name.startsWith('Survey · ')
      const grass = mesh.name === 'Survey · grass'
      const leaf = grass || mesh.name === 'Survey · bush'
      const span2 = leaf ? (focal * (grass ? 0.86 : 1.07)) ** 2 : 0
      batch.stones?.begin()
      batch.visible = mesh.visible
      batch.count = mesh.count
      batch.shadow = mesh.castShadow
      const m = mesh.instanceMatrix.array
      const water = mesh.parent === game.scatter.group && game.waterline
      const limit2 = limit * limit
      let nearest = Infinity
      let visible = 0,
        nearby = false
      for (let i = 0; i < mesh.count; i++) {
        const k = i * 16
        bounds.center.set(m[k + 12], m[k + 13] + (leaf ? 0.4 : 1.3), m[k + 14])
        const d = bounds.center.distanceToSquared(c.position)
        if (d > limit2) continue
        if (water && irrigated(water, bounds.center.x, bounds.center.z))
          continue
        const scale = Math.max(
          0.0001,
          m[k] * m[k] + m[k + 1] * m[k + 1] + m[k + 2] * m[k + 2],
          m[k + 4] * m[k + 4] + m[k + 5] * m[k + 5] + m[k + 6] * m[k + 6],
        )
        // The general bounds include a large allowance for jumping herds
        // and traffic. A plant only needs room for the folded stem.
        const fade = leaf ? plantScale(span2 * scale, d, grass) : 1
        if (!fade) continue
        bounds.radius = leaf
          ? 1.65 * Math.sqrt(scale) + 0.65
          : radius * Math.max(1, Math.sqrt(scale)) + 1.3
        if (
          d > (leaf && !shadows ? 8 * 8 : 29 * 29) &&
          !frustum.intersectsSphere(bounds)
        )
          continue
        if (
          d > 1250 &&
          behindDune(game.terrain, c.position, bounds.center, bounds.radius)
        )
          continue
        if (batch.stones?.select(i, d, scale, focal)) continue
        if (d < 65 * 65) nearby = true
        if (batch.detail) nearest = Math.min(nearest, d / scale)
        for (const { source, packed } of streams) {
          const stride = source.itemSize,
            offset = i * stride
          const dest = visible * stride
          for (let j = 0; j < stride; j++)
            packed.array[dest + j] = source.array[offset + j]
        }
        if (
          herd &&
          herds &&
          d < 58 * 58 &&
          batch.visible &&
          frustum.intersectsSphere(bounds)
        )
          herds.seat(
            herd,
            mesh === herd.coat,
            i,
            streams[0].packed.array,
            visible * 16,
            Math.sqrt(d),
            batch.grades,
          )
        if (displaced && d < 1600)
          disturb(game, streams[0].packed.array, visible * 16, leaf)
        if (fade < 1) {
          const a = streams[0].packed.array,
            start = visible * 16
          for (let j = start; j < start + 12; j++) a[j] *= fade
        }
        visible++
      }
      if (batch.detail && visible)
        mesh.geometry = batch.detail(
          focal / Math.max(0.1, Math.sqrt(nearest) - radius),
        )
      batch.stones?.submit()
      mesh.visible = batch.visible && visible > 0
      mesh.count = visible
      mesh.castShadow = batch.shadow && nearby
      for (const { owner, key, packed } of streams) {
        owner[key] = packed
        if (visible) uploadPrefix(packed, visible)
      }
    }
    herds?.submit()
  }
  const restore = () => {
    game.view?.chaseFaces?.(null)
    for (const item of hidden) item.visible = true
    hidden.length = 0
    for (const {
      mesh,
      count,
      streams,
      shadow,
      visible,
      original,
      detail,
      stones,
    } of batches) {
      stones?.restore()
      if (detail) mesh.geometry = original
      mesh.visible = visible
      mesh.count = count
      mesh.castShadow = shadow
      for (const { owner, key, source } of streams) owner[key] = source
    }
  }
  return (draw) => {
    apply()
    try {
      draw()
    } finally {
      restore()
    }
  }
}

// Survey meshes reuse the fieldwork shaders. A single RGB triple covers
// the entire fixed pool via the WebGL instance divisor, including its
// largest possible draw. No extra per-frame upload or shader variant.
export function surveyTint(mesh) {
  if (mesh.instanceColor || !mesh.instanceMatrix.count) return
  mesh.instanceColor = new InstancedBufferAttribute(
    new Float32Array([1, 1, 1]),
    3,
    false,
    mesh.instanceMatrix.count,
  )
}

// Herd transforms and their matching gait streams stay together. Use the
// nearest visible animal to choose one shared shape for the entire batch.
// Clusters are subpixel at each switch, with a margin for zoom and banking.
function animalDetail(full, streams, scale) {
  const versions = [full]
  for (const spacing of [0.016, 0.045]) {
    const geo = full.clone()
    const custom = streams.filter(
      (s) => s.packed.isInstancedBufferAttribute && s.owner === full.attributes,
    )
    for (const s of custom) geo.deleteAttribute(s.key)
    compact(geo, spacing * scale)
    for (const s of custom) geo.setAttribute(s.key, s.packed)
    versions.push(geo)
    full.addEventListener('dispose', () => geo.dispose())
  }
  let lod = 0
  return (pixels) => {
    pixels *= scale
    lod = pixels < (lod === 2 ? 15 : 12) ? 2 : pixels < (lod ? 49 : 40) ? 1 : 0
    return versions[lod]
  }
}

function rockDetail(mesh, full) {
  const far = mesh.distantRock
  full.addEventListener('dispose', () => far.dispose())
  let distant = false
  const size = full.boundingSphere.radius * 2
  return (pixels) => {
    distant = pixels * size < (distant ? 18 : 14)
    return distant ? far : full
  }
}
