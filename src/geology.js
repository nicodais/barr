import { bedrock } from './bedrock.js'
import { cutWadi } from './wadi-cliff.js'
import { footing } from './footing.js'
import { rockActivity, rockContact } from './scenery-contacts.js'
import { inCorridor } from './sprint.js'
import { onTrail } from './challenges.js'
import { summit } from './relief.js'
import { packSurface } from './landmark-batch.js'
import { fieldMaterial } from './finishes.js'
import * as T from 'three/webgpu'
import { paddock } from './paddock.js'

const tau = 2 * Math.PI
// Wadi walls are outside the recovery boundary. They need enough angular
// detail to keep the skyline, but never receive the close inspection of
// a drivable outcrop. Share each layout's index between all its cliffs.
function grid(bands, sectors, far) {
  return {
    bands,
    sectors,
    columns: sectors + 1,
    cap: (bands + 1) * (sectors + 1),
    all: Array.from({ length: bands + 1 }, (_, i) => i),
    far,
  }
}
const desertGrid = grid(26, 60, [0, 1, 2, 4, 7, 10, 13, 16, 19, 22, 24, 25, 26])
export const mobileGrid = grid(21, 48, [0, 1, 2, 4, 7, 10, 13, 16, 18, 20, 21])
const washGrid = grid(18, 48, [0, 1, 2, 4, 6, 9, 12, 15, 17, 18])
export function formationIndex(rings, layout = desertGrid) {
  const { bands, sectors, columns, cap } = layout
  rings ??= layout.all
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
export function cliffRanges(near, layout = desertGrid) {
  const far = formationIndex(layout.far, layout)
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
  index,
  wash = false,
  style = 3,
  bank,
  layout = wash ? washGrid : desertGrid,
) {
  const { bands, sectors, cap } = layout
  index ??= formationIndex(undefined, layout)
  const positions = new T.BufferAttribute(new Float32Array((cap + 1) * 3), 3),
    colors = new T.BufferAttribute(new Float32Array((cap + 1) * 3), 3)
  const rock = new T.Color(tint)
  if (wash)
    cutWadi(
      positions,
      colors,
      bands,
      sectors,
      radius,
      height,
      seed,
      hash,
      rock,
      bank,
    )
  else
    bedrock(
      positions,
      colors,
      radius,
      height,
      seed,
      hash,
      rock,
      style,
      bank,
      sectors,
    )
  return finishFace(positions, colors, index, layout)
}
function finishFace(positions, colors, index, { bands, sectors }) {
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
function collision(activity, geo, transform, spacing) {
  const p = new T.Vector3(),
    pos = geo.attributes.position
  const vertices = new Float32Array(3 * Math.ceil(pos.count / spacing))
  for (let i = 0, k = 0; i < pos.count; i += spacing, k += 3) {
    p.fromBufferAttribute(pos, i).applyMatrix4(transform).toArray(vertices, k)
  }
  activity.add(vertices)
}
// The apron darkens towards the sand plane. Follow the actual terrain
// under each angular column, including when the cliff cuts across a dune.
// Bake vertex colours on placement, without a frame-time texture lookup.
export function groundStone(g, peak, layout = desertGrid, bank) {
  const { bands, sectors, columns, cap } = layout
  const { position, color } = peak.geometry.attributes,
    m = peak.matrix.elements
  const rim = new Float32Array(2 * columns)
  const height = (x, z) =>
    g.groundAt(m[0] * x + m[8] * z + m[12], m[2] * x + m[10] * z + m[14]) -
    m[13]
  const center = height(0, 0)
  const clearance = new Float64Array(bands + 1)
  for (let i = 0; i < sectors; i++) {
    // Start with the slope along the radial column. Using the floor at
    // the bottom ring for every point darkens entire shelves on a bank.
    const foot = columns * 2 + i
    const dx = position.getX(foot),
      dz = position.getZ(foot)
    const floor = bank ? bank.feet[i] : height(dx, dz)
    const slope = (floor - center) / Math.max(0.001, dx * dx + dz * dz)
    // Store one meridian. A metre of vertical correction can span several
    // thin shelves on a steep slope, so allow the crossing to move between
    // pairs of rings. No new arrays or terrain lookups at draw time.
    for (let j = 0, k = i; j <= bands; j++, k += columns)
      clearance[j] =
        position.getY(k) -
        center -
        slope * (dx * position.getX(k) + dz * position.getZ(k))
    // Bracket the actual intersection with the two vertices around the
    // predicted contact. On steep banks the intersection can move across
    // multiple narrow ledges. The sampled foot already pins row two.
    const gap = (row) => {
      if (row === 2) return clearance[2]
      const k = i + row * columns
      return position.getY(k) - height(position.getX(k), position.getZ(k))
    }
    let row = 1
    while (row < bands && clearance[row] < 0) row++
    let top = gap(row),
      base
    if (top < 0) {
      while (top < 0 && row < bands) {
        base = top
        top = gap(++row)
      }
      base ??= gap(row - 1)
    } else {
      base = gap(row - 1)
      while (base >= 0 && row > 1) {
        top = base
        row--
        base = gap(row - 1)
      }
    }
    // An overhang can re-enter the bank just above a shallow contact.
    if (row > 3 && base > -0.25) {
      const lip = gap(row - 2)
      if (lip >= 0) {
        row -= 2
        top = lip
        base = gap(row - 1)
      }
    }
    const a = i + (row - 1) * columns,
      b = a + columns
    let t = Math.max(0, Math.min(1, -base / Math.max(1e-5, top - base)))
    const u = position.getX(a),
      v = position.getZ(a)
    const ex = position.getX(b) - u,
      ez = position.getZ(b) - v
    // Long, low shelves cross curved sand. Use one secant refinement.
    if ((ex * ex + ez * ez) * t * (1 - t) > 3.9 && top > 0 && base < 0) {
      const y = position.getY(a) * (1 - t) + position.getY(b) * t
      const err = y - height(u + t * ex, v + t * ez)
      t =
        err > 0 ? (t * -base) / (err - base) : t - ((1 - t) * err) / (top - err)
    }
    const x = u + t * ex,
      z = v + t * ez
    const correction =
      clearance[row - 1] + t * (clearance[row] - clearance[row - 1])
    rim[2 * i] = m[0] * x + m[8] * z + m[12]
    rim[2 * i + 1] = m[2] * x + m[10] * z + m[14]
    // A thin band of blown sand above the shaded seam picks up the
    // warm light from the dune. Bake both into the existing vertex tint.
    for (let j = 0, k = i; j <= bands; j++, k += columns) {
      const h = clearance[j] - correction
      if (h >= 3.8) continue
      const shade = Math.max(0, 1 - Math.max(0, h) / 1.52)
      const dust = Math.max(0, 1 - Math.abs(h - 1.35) / 2.45)
      const contact = 1 - 0.35 * shade * shade
      color.setXYZ(
        k,
        Math.min(1, color.getX(k) * contact + 0.169 * dust),
        Math.min(1, color.getY(k) * contact + 0.087 * dust),
        Math.min(1, color.getZ(k) * contact + 0.038 * dust),
      )
    }
  }
  for (let k = 0; k < cap; k += columns)
    color.setXYZ(k + sectors, color.getX(k), color.getY(k), color.getZ(k))
  rim[2 * sectors] = rim[0]
  rim[2 * sectors + 1] = rim[1]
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

// The rendered sand at an 8 m mesh spacing can be several metres below
// the analytic dune. Keep their loose stones on the actual triangles.
// Group by terrain tile so a camera turn never resamples the whole wash.
export function bankStones(g) {
  const cells = new Map()
  const terrain = g.terrain
  let revision = -1,
    ring = -1
  return {
    add(rock, floor, shadow) {
      const x = Math.floor(rock.x / 128),
        z = Math.floor(rock.z / 128)
      const key = x + ',' + z
      if (!cells.has(key)) cells.set(key, { x, z, stones: [] })
      cells.get(key).stones.push({ rock, floor, shadow })
    },
    update() {
      if (revision === terrain.revision && ring === terrain.distant?.version)
        return false
      revision = terrain.revision
      ring = terrain.distant?.version
      let dirty = false
      for (const [key, cell] of cells) {
        const chunk = terrain.chunks.get(key)
        const tag = chunk?.mesh ? chunk.revision || chunk.mesh.id + 1 : 0
        if (tag === cell.tag) continue
        if (!tag) {
          const { x, z } = cell.stones[0].rock
          if (terrain.distant?.height(cell.x, cell.z, x, z) == null) continue
        }
        cell.tag = tag
        for (const item of cell.stones) {
          const { rock, shadow } = item
          const floor = footing(g, rock.x, rock.z)
          const dy = floor - item.floor
          if (Math.abs(dy) < 0.001) continue
          item.floor = floor
          rock.matrix.elements[13] += dy
          rock.bounds.center.y += dy
          if (shadow) {
            shadow.top += dy
            shadow.floor = floor
          }
          if (rock.drawn) dirty = true
        }
      }
      return dirty
    },
  }
}

// The field library belongs to one drive session. All its regions share
// the same relief uniforms and rock maps. Keep the WebGL finish beside
// those maps so changing areas cannot delete both linked rock programs.
function rockFinish(g, lib) {
  if (lib.rockFinish) return lib.rockFinish
  const wall = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    map: lib.wallMap,
    normalMap: lib.wallNormal,
    normalScale: new T.Vector2(0.93, 0.93),
  })
  fieldMaterial(g, wall, 'wall')
  if (window.Desert.mobile && g.rig.renderer.isWebGLRenderer)
    lib.rockFinish = wall
  return wall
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
  const wall = rockFinish(g, lib)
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
  const delivery = window.Desert.delivery
  // A shared route can start at any of the four cafés. Anchor the rock
  // field to the district, independent of the order selected on retry.
  const initial = delivery ? { x: 0, z: 0 } : g.curPos
  const hunt = window.Desert.challenge === 'roam'
  // A formation can extend far beyond its centre. Apply the route margin
  // at placement and while searching along the original arc, before making
  // either the rendered rock or its solid hull.
  const blocked = (x, z, r) =>
    inCorridor(region, x, z, r) ||
    (hunt && onTrail(region, x, z, r)) ||
    delivery?.onLane?.(x, z, r)
  const wadi = window.Desert.wadi,
    trip = window.Desert.expedition
  const stones = bankStones(g)
  const activity =
    !course && !wadi && !trip
      ? rockActivity(g, sim, window.Desert.mobile)
      : null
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
  const up = new T.Vector3(0, 1, 0),
    bankNormal = new T.Vector3()
  const layout = wadi
    ? washGrid
    : window.Desert.mobile
      ? mobileGrid
      : desertGrid
  const cliffIndex = formationIndex(undefined, layout)
  const ranges = cliffRanges(cliffIndex, layout)
  function place(x, z, size, h, seed) {
    if (!canBuild(x, z, size)) return
    const rnd = (i) => hash(seed, i, 1205)
    const y = g.groundAt(x, z) - 1.3
    // Long bedding planes follow the wash. A small change of strike
    // between neighbours breaks up straight lines at each bend.
    const angle = wadi
      ? -Math.atan2(z, x) - Math.PI / 2 + (rnd(17) - 0.5) * 0.51
      : rnd(17) * tau
    const cos = Math.cos(angle),
      sin = Math.sin(angle)
    const bank = {
      feet: new Float64Array(layout.sectors),
      height: (u, v) =>
        g.groundAt(x + u * cos + v * sin, z - u * sin + v * cos) - y,
    }
    const geo = formation(
      size,
      h,
      seed,
      hash,
      tone,
      cliffIndex,
      !!wadi,
      style,
      bank,
      layout,
    )
    const peak = new T.Mesh(geo, wall)
    peak.name = 'Weathered sandstone'
    peak.position.set(x, y, z)
    peak.rotation.y = angle
    peak.receiveShadow = true
    peak.updateMatrix()
    const rim = groundStone(g, peak, layout, bank)
    packSurface(geo)
    local.add(peak)
    tower.push(peak)
    const profile = summit(peak)
    profile.rim = rim
    peaks.push(profile)
    if (activity) collision(activity, geo, peak.matrix, 9)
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
      // Set permanent hulls against the same two-metre triangles as
      // the wheels. Coarser, distant tiles only shift the visible copy.
      const fitBank = scale >= 2.4
      const floor =
        wadi || !fitBank
          ? g.groundAt(rx, rz)
          : footing(g, rx, rz, bankNormal, true)
      const slab = fitBank && (type === 'shale' || type === 'scree')
      const burial = slab
        ? 0.214
        : (type === 'bluff' ? 0.195 : 0.207) + (wadi ? 0.085 : 0)
      const stretch = slab
        ? 0.76 + rnd(q + 6) * 0.28
        : fitBank && !wadi
          ? 0.88 + rnd(q + 6) * 0.38
          : 1.1 + rnd(q + 6) * 0.59
      obj.position.set(rx, floor - scale * burial, rz)
      // Fallen slabs rest along the bank. A world-upright rock on a
      // 35-degree bank otherwise balances on just its uphill edge.
      // Reuse this plane for both the directional and contact shadows.
      let slopeX, slopeZ
      if (fitBank) {
        if (!wadi) {
          slopeX = -bankNormal.x / bankNormal.y
          slopeZ = -bankNormal.z / bankNormal.y
        } else {
          const reach = Math.max(0.6, scale * 0.32)
          slopeX =
            (g.groundAt(rx + reach, rz) - g.groundAt(rx - reach, rz)) /
            (2 * reach)
          slopeZ =
            (g.groundAt(rx, rz + reach) - g.groundAt(rx, rz - reach)) /
            (2 * reach)
        }
        bankNormal.set(-slopeX, slab ? 1 : 2, -slopeZ).normalize()
        obj.quaternion.setFromUnitVectors(up, bankNormal)
        obj.rotateY(angle + 0.29)
        obj.rotateX((rnd(q + 4) - 0.5) * 0.14)
      } else {
        obj.rotation.set(
          (rnd(q + 4) - 0.5) * 0.26,
          angle + 0.29,
          (rnd(q + 5) - 0.5) * 0.24,
        )
      }
      obj.scale.set(scale, scale * stretch, scale)
      obj.updateMatrix()
      const matrix = obj.matrix.clone()
      let shadow
      if (scale > 1.15) {
        // Physics uses a decimated hull. Keep an inexpensive envelope of
        // the actual visible outcrop for the chase lens as well.
        const geo = lib[type].geometry
        if (!geo.boundingBox) geo.computeBoundingBox()
        box.copy(geo.boundingBox).applyMatrix4(obj.matrix)
        const a = box.min,
          b = box.max
        shadow = {
          x: (a.x + b.x) * 0.5,
          z: (a.z + b.z) * 0.5,
          top: b.y,
          matrix,
          floor,
          slopeX,
          slopeZ,
          shell: lib.talus[type].far.attributes.position.array,
          height: b.y - floor,
          radius: 0.235 * (b.x - a.x + b.z - a.z),
        }
        clearance.push(shadow)
      }
      if (activity) {
        const geo = lib[type].geometry
        if (!geo.boundingBox) geo.computeBoundingBox()
        const height = geo.boundingBox.max.y * obj.scale.y - scale * burial
        if (rockContact(g, obj.matrix, scale, height))
          collision(
            activity,
            geo,
            obj.matrix,
            geo.attributes.position.count < 600 ? 5 : 25,
          )
      }
      const geo = lib[type].geometry
      if (!geo.boundingSphere) geo.computeBoundingSphere()
      const rock = {
        bounds: geo.boundingSphere.clone().applyMatrix4(obj.matrix),
        drawn: false,
        distant: false,
        matrix,
        x: rx,
        z: rz,
        type,
        size: scale,
        exposure: 1.06 + 0.32 * rnd(133 + j),
      }
      rocks.push(rock)
      stones.add(rock, floor, shadow)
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
      if (stones.update()) dirty = true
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
      if (wall !== lib.rockFinish) wall.dispose()
    },
  }
}
