// Static site meshes are baked directly in metres in the same coordinate
// system as the physical map. One material draw per finish for each site.
import * as T from 'three/webgpu'
import { Batch, floorOf, local, textile } from './expedition-art-mesh.js'
import { packSurface } from './landmark-batch.js'
import { reservePost } from './reserve-post.js'
import { towerProfile } from './tower.js'
import { masonry } from './site-stone.js'
import { plantations, leafMap, ghafProfile } from './site-trees.js'
import { windMarkers } from './summit.js'
import { camps } from './site-camps.js'
import { industrial, planIndustrial } from './industrial-layout.js'
import { infrastructure } from './site-industry.js'
import { mobile } from './performance.js'
import { sharjahArt } from './sharjah-art.js'
import { sharjahParts } from './sharjah-layout.js'
import { serviceStop } from './delivery-stop.js'

let weave
const makers = {
  ...masonry,
  ...plantations,
  ...camps,
  ...infrastructure,
  ...sharjahArt,
}
export function site(
  loc,
  ground,
  stone,
  palms,
  phone = mobile,
  shapes,
  region,
) {
  const model = loc.model || loc.id
  // The Sharjah fort has its own model. Only the wildlife reserve
  // replaces the traditional Liwa tower while keeping its discovery ID.
  const reserve = model === 'watchtower' && region === 'lahbab'
  const make = reserve ? reservePost : makers[model]
  if (!make || (loc.id === 'ghaf' && !phone)) return null
  const root = new T.Group()
  root.name = loc.id
  const floor = floorOf({ groundAt: ground })
  const yaw = loc.service?.yaw ?? (loc.id === 'falaj' ? 0.5 : 0)
  const f = local({ ...loc, yaw }, floor)
  const shadow = []
  const fronds = loc.id === 'oasis' ? [] : null
  const bounds = new T.Sphere()
  // Each record describes a tapered volume projected onto the existing
  // sand shadow map. No new framebuffer or light is required.
  function cast(x, z, r, h, base = 0, strength = 1, top = r) {
    const p = f(x, 0, z)
    shadow.push([p[0], p[2], r, h, base, strength, top])
  }
  const wood = new Batch(),
    body = new Batch(),
    rock = new Batch(),
    fine = new Batch(),
    metal = new Batch(),
    leaves = new Batch(),
    light = new Batch()
  const details = [],
    individual = []
  function add(batch, material, name, detail = false) {
    if (!batch.ids.length) return
    const m = batch.mesh(material, name),
      geo = m.geometry
    if (!material.map) geo.deleteAttribute('uv')
    m.castShadow = true
    // Only broad, long-range finishes belong in the GL opening pass.
    if (batch === rock) m.userData.finish = 'stone'
    if (batch === wood) m.userData.finish = 'wood'
    if (batch === leaves) m.userData.finish = 'foliage'
    if (batch === body) m.userData.finish = material.map ? 'cloth' : 'plain'
    // Register the moving cloth before packing. Keep its animated
    // normals at full precision and include the complete wind envelope.
    if (batch === body && loc.id === 'famousdune')
      root.waveFlags = windMarkers(m)
    bounds.union(geo.boundingSphere)
    packSurface(geo)
    root.add(m)
    if (typeof detail === 'number')
      individual.push({
        mesh: m,
        center: geo.boundingSphere.center,
        range: detail,
      })
    else if (detail) details.push(m)
    return m
  }
  const standard = (options) =>
    new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.88,
      ...options,
    })
  const plan = industrial(loc.id)
    ? planIndustrial(loc, floor, shapes(loc.id))
    : sharjahParts(loc)
  const selectStructure = make({
    floor,
    region,
    plan,
    wood,
    f,
    body,
    rock,
    fine,
    leaves,
    metal,
    light,
    cast,
    fronds,
    loc,
    palms,
    add,
    standard,
  })
  if (loc.service)
    serviceStop(loc, body, sharjahArt[model] ? body : fine, f, cast)
  if (wood.ids.length) {
    const mat = stone(0xffffff, 0.94, 0, 0.14, 'wood')
    mat.vertexColors = true
    add(wood, mat, model === 'ghaf' ? 'Ghaf bark' : 'Palm fibre')
  }
  if (rock.ids.length) {
    const mat = stone(0xffffff)
    mat.vertexColors = true
    add(rock, mat, 'Windworn limestone')
    if (sharjahArt[model]) {
      const profile = new Batch()
      make({ rock: profile, plan, f, cast() {}, distant: true })
      const proxy = add(profile, mat, 'Distant ' + loc.name)
      proxy.userData.finish = 'stone'
      proxy.visible = false
      root.chooseDetail = profileSwitch(root.children, proxy, bounds)
    }
  }
  // The upper right quarter of the textile atlas is just white. Batches
  // using only that swatch need neither UVs nor a texture lookup.
  const cloth = (batch) =>
    standard({
      side: T.DoubleSide,
      map: batch.uv.some((value) => value < 0.5) ? (weave ??= textile()) : null,
    })
  if (body.ids.length) add(body, cloth(body), 'Structures')
  if (fine.ids.length) add(fine, cloth(fine), 'Fittings', true)
  if (metal.ids.length)
    add(
      metal,
      standard({ metalness: 0.58, roughness: 0.4, side: T.DoubleSide }),
      'Burnished metal',
      true,
    )
  if (light.ids.length) {
    const lamps = add(
      light,
      new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }),
      'Lantern glass',
      true,
    )
    // Warm lanterns and the coal bed share one unlit draw. Only vary the
    // colour multiplier when the close detail batch can be seen.
    lamps.castShadow = false
    const seed = loc.x * 0.13 + loc.z * 0.19
    const hearth = model === 'coffeehearth' || model === 'majlis'
    root.firelight = (sand, night) => {
      if (!lamps.visible) return
      const t = sand?.uSandTime?.value || 0
      const shimmer = hearth
        ? 0.075 * Math.sin(t * 10.7 + seed) +
          0.052 * Math.sin(t * 17.1 - seed) +
          0.045 * Math.sin(t * 4.3)
        : 0
      const glow = 0.94 + night * (0.98 + shimmer)
      lamps.material.color.setRGB(
        glow,
        glow * (1 - 0.13 * night),
        glow * (1 - 0.29 * night),
      )
    }
  }
  if (leaves.ids.length) {
    const crown = add(
      leaves,
      standard({
        side: T.DoubleSide,
        map: leafMap(),
        // The smallest leaflet mip is 41.2% covered. Higher cutoffs
        // stripped the crown entirely on distant, low-resolution views.
        alphaTest: model === 'ghaf' ? 0.4 : 0.46,
        roughness: 0.98,
      }),
      'Pinnate foliage',
    )
    if (model === 'ghaf') ghafProfile(root, crown, bounds)
  }
  bounds.radius += 2
  root.userData.landmarkBounds = bounds
  root.userData.sunShapes = shadow
  if (model === 'watchtower') root.userData.solidShadow = true
  if (fronds) root.userData.sunFronds = new Float32Array(fronds)
  if (model === 'watchtower' && !reserve)
    towerProfile(root, loc.x, floor(loc.x, loc.z), loc.z)
  else if (details.length || individual.length) {
    const cutoff = bounds.radius + 64
    root.chooseDetail = (eye, focal) => {
      if (model === 'pylons') selectStructure(eye, focal)
      if (details.length) {
        const show =
          eye.distanceToSquared(bounds.center) <
          (cutoff + (details[0].visible ? 12 : 0)) ** 2
        if (show !== details[0].visible)
          for (const mesh of details) mesh.visible = show
      }
      // Linear sites run over 130 m. Select hardware independently at
      // each support while retaining the complete line.
      for (let i = 0; i < individual.length; i++) {
        const { mesh, center, range } = individual[i]
        mesh.visible =
          eye.distanceToSquared(center) < (range + (mesh.visible ? 12 : 0)) ** 2
      }
    }
  }
  return root
}

// Keep all three silhouettes in a single draw each as the player crests
// a dune. The camera focal length is in render pixels, so a phone need
// not resolve window hardware at the same range as a desktop.
function profileSwitch(meshes, proxy, bounds) {
  return (eye, focal = 460) => {
    const edge = bounds.radius + Math.max(100, Math.min(280, focal * 0.32))
    const far =
      eye.distanceToSquared(bounds.center) >
      (edge + (proxy.visible ? 0 : 24)) ** 2
    if (proxy.visible === far) return
    for (const m of meshes) m.visible = m === proxy ? far : !far
  }
}
