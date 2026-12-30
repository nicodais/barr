import { cutWadi } from './wadi-cliff.js'
import { rockActivity, rockContact } from './scenery-contacts.js'
import { inCorridor } from './sprint.js'
import { onTrail } from './challenges.js'
import { summit } from './relief.js'
import { packSurface } from './landmark-batch.js'
import { fieldMaterial } from './finishes.js'
import * as T from 'three/webgpu'
import { paddock } from './paddock.js'

const tau = 2 * Math.PI
const bands = 26,
  sectors = 60,
  columns = sectors + 1,
  cap = (bands + 1) * columns
// All cliffs in a canyon share a grid topology and are disposed together.
// Only the vertex attributes, shadow samples and hulls differ by location.
const allRings = Array.from({ length: bands + 1 }, (_, i) => i)
export function formationIndex(rings = allRings) {
  const indices = new Uint16Array((2 * rings.length - 1) * sectors * 3)
  let cursor = 0
  for (let j = 1; j < rings.length; j++)
    for (let k = 1; k <= sectors; k++) {
      const i = rings[j] * columns + k,
        u = rings[j - 1] * columns + k
      indices[cursor++] = u - 1
      indices[cursor++] = i - 1
      indices[cursor++] = u
      indices[cursor++] = u
      indices[cursor++] = i - 1
      indices[cursor++] = i
    }
  for (let k = 0; k < sectors; k++) {
    const i = bands * columns + k
    indices[cursor++] = i + 1
    indices[cursor++] = i
    indices[cursor++] = cap
  }
  return new T.BufferAttribute(indices, 1)
}

// On the skyline keep every angular column, the contact apron and the
// crest. Thin just the intermediate shelves. A range switch changes no
// vertex attributes, scene objects, buffers, physics or shadow samples.
export function cliffRanges(near) {
  const far = formationIndex([0, 1, 2, 4, 7, 10, 13, 16, 19, 22, 24, 25, 26])
  const index = new Uint16Array(near.count + far.count)
  index.set(near.array)
  index.set(far.array, near.count)
  return {
    index: new T.BufferAttribute(index, 1),
    near: near.count,
    far: far.count,
  }
}
export function cliffDetail(geo, ranges, eye, center, focal) {
  const r = geo.boundingSphere.radius
  const d2 = eye.distanceToSquared(center)
  const limit = geo.drawRange.start ? 105 : 85
  const coarse = d2 > (r + 15) ** 2 && (r * focal) ** 2 < d2 * limit * limit
  const start = coarse ? ranges.near : 0
  if (start !== geo.drawRange.start)
    geo.setDrawRange(start, coarse ? ranges.far : ranges.near)
}
// Build strata around the footprint of a fractured ridge. Each vertical joint
// runs through several beds, and the harder cap breaks up into slanted blocks.
// The shadow heightfield and physics hull both read back these positions.
export function formation(
  radius,
  height,
  seed,
  hash,
  tint,
  index = formationIndex(),
  wash = false,
) {
  const positions = new T.BufferAttribute(new Float32Array((cap + 1) * 3), 3),
    colors = new T.BufferAttribute(new Float32Array((cap + 1) * 3), 3)
  const rand = (i) => hash(seed, i, 861)
  const angle = rand(5) * tau
  const rock = new T.Color(tint)
  if (wash) {
    cutWadi(positions, colors, bands, sectors, radius, height, seed, hash, rock)
    return finishFace(positions, colors, index)
  }
  const tilt = (rand(30) - 0.5) * 0.25,
    dip = (rand(31) - 0.5) * 0.35
  const grade = 0.05 + rand(12) * 0.45
  const wide = 0.48 + rand(17) * 0.46
  const skew = (rand(1) - 0.5) * 0.53
  const joint = 3 + Math.floor(rand(99) * 5),
    offset = rand(100) * tau
  const shelf = 0.028 + 0.148 * rand(28)
  const split = rand(16)
  const dipA = rand(19) * tau
  const peakScale = 0.73 + 0.41 * rand(32)
  const heightScale = height * peakScale
  const toe = 0.82 + rand(26) * 0.22
  for (let j = 0; j <= bands; j++) {
    // Thin shelves above a buried apron, finishing with a rounded cap.
    const bed = Math.max(0, Math.floor((j - 3) / 4)),
      id = (j + 1) % 4
    const hard = rand(bed + 71)
    const steps = [-0.023, 0.006, 0.018, -0.009]
    const t = j < 2 ? 0 : j === bands ? 1 : (j - 2) / 24
    const f = t + Math.sin(t * Math.PI) * steps[id] * 0.69
    const cut =
      1 -
      0.078 * Math.min(1, f * 4.35) -
      0.29 * f -
      grade * f ** 1.6 -
      (0.105 + 0.31 * rand(22)) * f ** 8
    const crest = j < 2 ? 1.09 : j === bands ? 0.011 : Math.max(0.126, cut)
    const ledge =
      j <= 2 || j >= bands - 1
        ? 0
        : (hard - 0.41) * 0.047 + steps[id] * (0.66 + hard * 1.53)
    for (let k = 0; k <= sectors; k++) {
      const a = ((k % sectors) / sectors) * tau,
        c = Math.cos(a),
        s = Math.sin(a)
      const across = Math.cos(a - dipA),
        along = Math.sin(a - dipA)
      const A = a + 0.075 * f * Math.sin(6 * a + offset)
      const face =
        0.49 + 0.51 * Math.abs(Math.cos(joint * A + angle + f * 0.32))
      const tiltBed = Math.sin(A * 2.0 + angle) * 0.075
      const notch = Math.pow(
        0.5 + 0.5 * Math.cos((joint + 2) * A + offset + 0.58 * f),
        14,
      )
      const dx = Math.abs(Math.sin(A - 0.76 * offset))
      const fault = (0.3 + 0.68 * split) * Math.pow(1 - dx, 4)
      const scale =
        0.92 +
        0.083 * Math.cos(5 * a + angle) +
        0.11 * Math.sin(3 * a - 2 * angle) -
        shelf * notch +
        0.104 * Math.cos(a * 2 + offset) +
        0.087 * Math.cos(11 * A + angle) -
        0.33 * fault +
        0.106 * (face - 0.76) +
        0.024 * Math.sin(23 * A + 0.83 * f)
      const chips = hash(seed + (k % sectors), j) - 0.5
      const r = radius * toe * (crest + ledge) * (scale + 0.046 * chips)
      const x = r * c + radius * skew * f,
        z = r * s * wide
      const slab =
        heightScale *
        (0.086 * tiltBed +
          0.023 * Math.sin(4 * a + angle + f * 1.2) +
          0.015 * chips)
      const benches =
        f ** 0.74 *
        (0.19 * across +
          0.083 * Math.sin(4 * a + angle) -
          0.17 * fault +
          0.054 * along)
      const y =
        j === 0
          ? -Math.max(radius * 1.04, heightScale * 0.82)
          : j === 1
            ? -0.22 * heightScale
            : heightScale * (f + benches * (1 - f ** 5)) +
              x * tilt +
              z * dip +
              slab * (1 - f ** 10)
      const vertex = j * columns + k
      positions.setXYZ(vertex, x, y, z)
      const band =
        (0.86 + 0.32 * hard + 2.25 * ledge) *
        (0.9 + 0.142 * face - 0.3 * notch - 0.18 * fault + 0.119 * chips)
      const gain = (j === 0 ? 0.38 : j === 1 ? 0.57 : band) * (0.78 + 0.275 * f)
      colors.setXYZ(
        vertex,
        rock.r * gain,
        rock.g * gain * (0.92 + 0.099 * hard),
        rock.b * gain * (0.88 + 0.17 * hard),
      )
    }
  }
  positions.setXYZ(cap, radius * skew, heightScale + radius * skew * tilt, 0)
  colors.setXYZ(cap, rock.r, rock.g, rock.b)
  return finishFace(positions, colors, index)
}
function finishFace(positions, colors, index) {
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', positions)
  geo.setAttribute('color', colors)
  geo.setIndex(index)
  geo.computeVertexNormals()
  // Average the coincident end vertices of each ring. The cylindrical
  // unwrap previously left a hard vertical edge on every outcrop.
  const n = geo.attributes.normal,
    seam = new T.Vector3()
  for (let j = 0; j <= bands; j++) {
    const a = j * (sectors + 1),
      b = a + sectors
    seam
      .set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b))
      .normalize()
    for (const i of [a, b]) n.setXYZ(i, seam.x, seam.y, seam.z)
  }
  geo.computeBoundingSphere()
  return geo
}
function collision(g, sim, activity, geo, transform, spacing) {
  const points = [],
    p = new T.Vector3(),
    pos = geo.attributes.position
  for (let i = 0; i < pos.count; i += spacing) {
    p.fromBufferAttribute(pos, i).applyMatrix4(transform)
    points.push(p.x, p.y, p.z)
  }
  const vertices = new Float32Array(points)
  const desc = sim.ColliderDesc.convexHull(vertices)
  if (desc)
    activity.add(
      g.world.createCollider(desc.setFriction(0.72).setRestitution(0.04)),
      vertices,
    )
}
// The apron darkens towards the sand plane. Follow the actual terrain
// under each angular column, including when the cliff cuts across a dune.
// Bake vertex colours on placement, without a frame-time texture lookup.
export function groundStone(g, peak) {
  const { position, color } = peak.geometry.attributes,
    m = peak.matrix.elements
  const count = position.count - 1
  const floor = new Float64Array(columns)
  const rim = new Float32Array(2 * columns)
  for (let i = 0; i < columns - 1; i++) {
    const k = columns * 2 + i,
      x = position.getX(k),
      z = position.getZ(k)
    floor[i] =
      g.groundAt(m[0] * x + m[8] * z + m[12], m[2] * x + m[10] * z + m[14]) -
      m[13]
  }
  // Locate the actual sand crossing on each column, including deep
  // valleys. A single convex footprint would shade the gaps between toes.
  for (let i = 0; i < sectors; i++) {
    let b = i + columns
    while (b < bands * columns && position.getY(b) < floor[i]) b += columns
    const a = b - columns
    const y0 = position.getY(a)
    const t = Math.max(
      0,
      Math.min(1, (floor[i] - y0) / Math.max(0.001, position.getY(b) - y0)),
    )
    const x = position.getX(a) * (1 - t) + position.getX(b) * t
    const z = position.getZ(a) * (1 - t) + position.getZ(b) * t
    rim[2 * i] = m[0] * x + m[8] * z + m[12]
    rim[2 * i + 1] = m[2] * x + m[10] * z + m[14]
  }
  rim[2 * sectors] = rim[0]
  rim[2 * sectors + 1] = rim[1]
  floor[columns - 1] = floor[0]
  for (let k = 0; k < count; k++) {
    const h = position.getY(k) - floor[k % columns]
    if (h >= 2.7) continue
    const shadow = Math.min(1, Math.max(0, (2.7 - h) * 0.36))
    const t = shadow * shadow
    color.setXYZ(
      k,
      color.getX(k) * (1 - 0.43 * t),
      color.getY(k) * (1 - 0.45 * t),
      color.getZ(k) * (1 - 0.39 * t),
    )
  }
  return rim
}
// Screen-space switch with a dead band. A close rock keeps all of its
// detail even on a small viewport or when the frame budget steps down.
export function distantOutcrop(rock, eye, focal) {
  const { center, radius } = rock.bounds
  const d2 = center.distanceToSquared(eye)
  if (d2 < (radius + 13) ** 2) return false
  const boulder = rock.type === 'bluff' || rock.type === 'crag'
  const limit = boulder ? 64 : 21
  const width = rock.size * focal
  const threshold = rock.distant ? 1.26 * limit : limit
  return width * width < threshold * threshold * d2
}

export function canyon(
  g,
  sim,
  root,
  course,
  region,
  lib,
  hash,
  batch,
  write,
  upload,
) {
  const local = new T.Group()
  const style =
    course?.stageId >= 0
      ? Math.floor(course.stageId / 3)
      : ['liwa', 'fossilrock', 'badayer', 'lahbab'].indexOf(region)
  const tone = [0xd7b295, 0xe6ccb2, 0xd7a387, 0xd1aa94][style] || 0xba7f59
  const wall = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    map: lib.wallMap,
    normalMap: lib.wallNormal,
    normalScale: new T.Vector2(0.93, 0.93),
  })
  fieldMaterial(g, wall, 'wall')
  const peaks = (g.terrain.peaks = [])
  const clearance = (g.terrain.chaseRocks = [])
  const box = new T.Box3()
  const tower = [],
    rocks = [],
    pools = {}
  for (const [key, cap] of [
    ['crag', 18],
    ['bluff', 23],
    ['scree', 64],
    ['shale', 82],
  ]) {
    const { near, far } = lib.talus[key]
    const name = 'Outcrop ' + key
    const close = (pools[key] = batch(
      local,
      { geometry: near, material: wall },
      cap,
      name,
    ))
    close.distantBatch = pools[key + 'Far'] = batch(
      local,
      { geometry: far, material: wall },
      cap,
      name + ' · distance',
    )
  }
  const protectedAreas = course ? [] : g.regionPois()
  const initial = g.curPos
  const hunt = window.Desert.challenge === 'roam'
  // A formation can extend far beyond its centre. Apply the route margin
  // at placement and while searching along the original arc, before making
  // either the rendered rock or its solid hull.
  const blocked = (x, z, r) =>
    inCorridor(region, x, z, r) || (hunt && onTrail(region, x, z, r))
  const wadi = window.Desert.wadi,
    trip = window.Desert.expedition
  const activity = !course && !wadi && !trip ? rockActivity(g) : null
  g.terrain.rockActivity = activity
  const canBuild = (x, z, r) => {
    if (trip) return Math.abs(trip.side(x, z)) > trip.width + 16 + r * 1.9
    if (wadi) return Math.abs(wadi.side(x, z)) > 13 + r * 1.35
    if (course) {
      const loc = course.locate(x, z)
      return !loc || Math.abs(loc.d) > 26 + r * 1.25
    }
    if (
      region === 'liwa' &&
      Math.abs(x - 235) < 57 + r &&
      z > -400 - r &&
      z < 340 + r
    )
      return false
    if (blocked(x, z, r)) return false
    if (Math.hypot(x - initial.x, z - initial.z) < r + 65) return false
    return !protectedAreas.some(
      (p) => Math.hypot(x - p.x, z - p.z) < p.radius + r + 21,
    )
  }
  const obj = new T.Object3D()
  const cliffIndex = formationIndex()
  const ranges = cliffRanges(cliffIndex)
  function place(x, z, size, h, seed) {
    if (!canBuild(x, z, size)) return
    const rnd = (i) => hash(seed, i, 1205)
    const geo = formation(size, h, seed, hash, tone, cliffIndex, !!wadi)
    const peak = new T.Mesh(geo, wall)
    peak.name = 'Weathered sandstone'
    peak.position.set(x, g.groundAt(x, z) - 1.3, z)
    peak.rotation.y = rnd(17) * tau
    peak.receiveShadow = true
    peak.updateMatrix()
    const rim = groundStone(g, peak)
    packSurface(geo)
    local.add(peak)
    tower.push(peak)
    const profile = summit(peak)
    profile.rim = rim
    peaks.push(profile)
    if (activity) collision(g, sim, activity, geo, peak.matrix, 9)
    // Use the full-resolution index for summit(), normals and contacts.
    geo.setIndex(ranges.index)
    geo.setDrawRange(0, ranges.near)
    peak.userData.cliffCenter = geo.boundingSphere.center
      .clone()
      .applyMatrix4(peak.matrix)
    for (let j = 0; j < 13; j++) {
      const q = 10 + j * 7,
        angle = rnd(q) * tau
      const type =
        j < 3 ? (j === 0 ? 'crag' : 'bluff') : j % 2 ? 'scree' : 'shale'
      const scale =
        size * (j < 3 ? 0.38 + rnd(q + 1) * 0.44 : 0.082 + rnd(q + 2) * 0.21)
      const d =
        size * (j < 3 ? 0.62 + rnd(q + 3) * 0.39 : 0.88 + rnd(q + 3) * 0.55)
      const rx = x + Math.sin(angle) * d,
        rz = z + Math.cos(angle) * d
      if (!canBuild(rx, rz, scale * 0.58)) continue
      const floor = g.groundAt(rx, rz)
      // Outside the channel the wash has steep, soft banks. Seat the
      // debris deeper so that the uphill edge stays buried at low detail.
      const burial = (type === 'bluff' ? 0.195 : 0.207) + (wadi ? 0.085 : 0)
      obj.position.set(rx, floor - scale * burial, rz)
      obj.rotation.set(
        (rnd(q + 4) - 0.5) * 0.26,
        angle + 0.29,
        (rnd(q + 5) - 0.5) * 0.24,
      )
      obj.scale.set(scale, scale * (1.1 + rnd(q + 6) * 0.59), scale)
      obj.updateMatrix()
      const matrix = obj.matrix.clone()
      if (scale > 1.15) {
        // Physics uses a decimated hull. Keep an inexpensive envelope of
        // the actual visible outcrop for the chase lens as well.
        const geo = lib[type].geometry
        if (!geo.boundingBox) geo.computeBoundingBox()
        box.copy(geo.boundingBox).applyMatrix4(obj.matrix)
        const a = box.min,
          b = box.max
        clearance.push({
          x: (a.x + b.x) * 0.5,
          z: (a.z + b.z) * 0.5,
          top: b.y,
          matrix,
          floor,
          shell: lib.talus[type].far.attributes.position.array,
          height: b.y - floor,
          radius: 0.235 * (b.x - a.x + b.z - a.z),
        })
      }
      if (activity) {
        const geo = lib[type].geometry
        if (!geo.boundingBox) geo.computeBoundingBox()
        const height = geo.boundingBox.max.y * obj.scale.y - scale * burial
        if (rockContact(g, obj.matrix, scale, height))
          collision(
            g,
            sim,
            activity,
            geo,
            obj.matrix,
            geo.attributes.position.count < 600 ? 5 : 25,
          )
      }
      const geo = lib[type].geometry
      if (!geo.boundingSphere) geo.computeBoundingSphere()
      rocks.push({
        bounds: geo.boundingSphere.clone().applyMatrix4(obj.matrix),
        drawn: false,
        distant: false,
        matrix,
        x: rx,
        z: rz,
        type,
        size: scale,
        exposure: 1.06 + 0.32 * rnd(133 + j),
      })
    }
  }
  let signals
  if (wadi) {
    // These walls are beyond the hard recovery boundary. No static
    // physics meshes are needed on either side of the driveable bed.
    for (let i = 0; i < 48; i++) {
      const k = 4201 + i,
        r = 9 + hash(k, 5) * 13
      const p = wadi.point(
        (i * wadi.length) / 48 + 7,
        (i % 2 ? 1 : -1) * (15 + r * 1.53 + hash(k, 6) * 10),
      )
      place(p.x, p.z, r, 11 + hash(k, 12) * 24, k)
    }
  } else if (course) {
    if (g.courseScenery?.group.children[0])
      g.courseScenery.group.children[0].visible = false
    const count = Math.round(course.length / (style === 1 ? 55 : 119))
    for (let i = 0; i < count; i++) {
      const s = ((i + 0.57) * course.length) / count,
        k = i + 83 * (style + 2)
      const r = 13 + hash(k, 9) * 24
      let point = course.at(s, (i % 2 ? -1 : 1) * (r + 39 + hash(k, 1) * 74))
      if (Math.hypot(point.x - course.at(0).x, point.z - course.at(0).z) > 138)
        place(
          point.x,
          point.z,
          r,
          r * (0.45 + hash(k, 11) * (style === 1 ? 1.57 : 0.72)),
          k,
        )
    }
    for (let [i, s, offset, r, h] of [
      [921, 132, 110, 47, 34],
      [922, 214, -156, 64, 35],
      [923, 103, 91, 21, 17],
      [924, 189, 123, 44, 19],
      [925, 179, -133, 37, 22],
    ]) {
      let point = course.at(s, offset)
      place(point.x, point.z, r, h, i + style * 8)
    }
    signals = paddock(course, g, local)
  } else {
    // Annular outcrops keep the main run-up clear. Check every formation
    // against the spawn area and the existing points of interest.
    for (let i = 0; i < 31; i++) {
      const seed = 122 + i + style * 305
      const t = i * 2.39996 + 0.73
      const d = i === 0 ? 169 : i === 1 ? 227 : 288 + hash(seed, 7) * 545
      const radius = 18 + hash(seed, 2) * 27
      // Keep the formations on the skyline. If the seeded position
      // blocks a sprint, move it along its original arc to the shoulder.
      let angle = t
      for (
        let j = 1;
        j <= 8 &&
        blocked(
          initial.x + Math.sin(angle) * d,
          initial.z + Math.cos(angle) * d,
          radius,
        );
        j++
      ) {
        angle = t + (j % 2 ? -1 : 1) * Math.ceil(j * 0.5) * 0.102
      }
      place(
        initial.x + Math.sin(angle) * d,
        initial.z + Math.cos(angle) * d,
        radius,
        radius * (0.49 + hash(seed, 15) * (style === 1 ? 1.44 : 0.62)),
        seed,
      )
    }
  }
  activity?.update(initial)
  root.add(local)
  const closest = [],
    batches = Object.values(pools)
  let lastX = Infinity,
    lastZ = Infinity,
    tier
  function refresh(x, z) {
    lastX = x
    lastZ = z
    tier = g.tier
    for (const p of tower) {
      const d = Math.hypot(x - p.position.x, z - p.position.z)
      p.visible = d < g.rig.fog.far + 75
      p.castShadow = d < 103 && tier !== 'low'
    }
    closest.length = 0
    for (const p of rocks) {
      const d = (p.x - x) ** 2 + (p.z - z) ** 2
      if (d < Math.min(tier === 'low' ? 173 : 290, p.size * 25 + 62) ** 2) {
        p.distance = d
        closest.push(p)
      }
    }
    closest.sort((a, b) => a.distance - b.distance)
  }
  return {
    update(volume) {
      signals?.()
      const camera = g.chase.camera
      const { x, z } = camera.position
      const focal =
        g.rig.renderer.domElement.height *
        0.5 *
        camera.projectionMatrix.elements[5]
      let dirty =
        Math.abs(x - lastX) + Math.abs(z - lastZ) >= 4 || tier !== g.tier
      if (dirty) refresh(x, z)
      for (const peak of tower)
        if (peak.visible)
          cliffDetail(
            peak.geometry,
            ranges,
            camera.position,
            peak.userData.cliffCenter,
            focal,
          )
      // New camera headings do not alter the colliders or the chase
      // clearance list. Only re-upload a batch if its membership changed.
      for (const p of closest) {
        const draw = !volume || volume.intersectsSphere(p.bounds)
        const distant = draw && distantOutcrop(p, camera.position, focal)
        if (draw !== p.drawn || distant !== p.distant) {
          p.drawn = draw
          p.distant = distant
          dirty = true
        }
      }
      if (!dirty) return
      for (const m of batches) m.count = 0
      for (const p of closest)
        if (p.drawn) {
          const near = pools[p.type],
            far = near.distantBatch
          // Retain exactly the nearest original instances. Two pools
          // never double the per-species budget or add new obstacles.
          if (near.count + (far?.count ?? 0) >= near.instanceMatrix.count)
            continue
          write(p.distant && far ? far : near, p.matrix, tone, p.exposure)
        }
      for (const m of batches) {
        m.castShadow = tier !== 'low'
        upload(m)
      }
    },
    dispose() {
      if (g.terrain.rockActivity === activity) g.terrain.rockActivity = null
      clearance.length = 0
      root.remove(local)
      for (const m of Object.values(pools)) m.dispose()
      local.traverse((o) => {
        if (o.isMesh && !o.isInstancedMesh) {
          o.geometry.dispose()
          if (o.material !== wall) {
            o.material.map?.dispose()
            o.material.dispose()
          }
        }
      })
      wall.dispose()
    },
  }
}
