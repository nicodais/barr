import { gardenBanks, irrigated } from './garden-layout.js'
import { Box3, Vector3 } from 'three/webgpu'
import { inCorridor } from './sprint.js'
import { floorOf } from './expedition-art-mesh.js'
import { industrial, planIndustrial } from './industrial-layout.js'
import { onTrail } from './challenges.js'
import { sharjahParts } from './sharjah-layout.js'
// Rigid shapes go into the same Rapier world as the chassis. Everything
// light stays out of the suspension rays and extreme-mode damage events.
// A new landmarkColliders array is installed every time the region changes.
const layers = new WeakMap()
const cellId = (x, z) => x * 65536 + z
const bucket = (v) => Math.floor(v / 12)
function layer(list) {
  let cells = layers.get(list)
  if (!cells) layers.set(list, (cells = new Map()))
  return cells
}
function add(cells, x, y, z, r, h, loss, contact) {
  const id = cellId(bucket(x), bucket(z))
  let near = cells.get(id)
  if (!near) cells.set(id, (near = []))
  near.push({ x, y, z, r, h, loss, contact })
}

// Dimensions are half-extents in metres. A long but very thin fence rail,
// a flagstaff, and the top of a canopy must never form an invisible wall.
export function solidLandmark(id, p) {
  if (id === 'ghaf' || (id === 'oasis' && p.kind === 'cyl')) return true
  if (p.kind === 'cyl') return p.r >= 1.25 && p.hy >= 0.5
  return (
    p.hy >= 0.35 && Math.max(p.hx, p.hz) >= 1.2 && Math.min(p.hx, p.hz) >= 0.29
  )
}
const finds = {
  tyre: [0.52, 0.42, 0.031],
  cairn: [0.38, 1.56, 0.038],
  fridge: [0.5, 1.66, 0.055],
  skull: [0.34, 0.32, 0.012],
  sandal: [0.19, 0.11, 0.006],
  drum: [0.34, 0.9, 0.039],
  chair: [0.35, 0.86, 0.023],
}
export function landmarkContacts(
  sim,
  world,
  pois,
  shapes,
  heading,
  ground,
  items,
) {
  const list = [],
    cells = layer(list)
  for (const loc of pois) {
    const yaw = loc.service?.yaw ?? heading(loc.id),
      cos = Math.cos(yaw),
      sin = Math.sin(yaw)
    const original = sharjahParts(loc) ?? shapes(loc.id)
    const parts = loc.service ? original.concat(loc.service.contacts) : original
    if (loc.id === 'oasis') {
      const floor = floorOf({ groundAt: ground })
      gardenBanks((key, dx, dz, r, height) => {
        const x = loc.x + dx,
          z = loc.z + dz
        add(cells, x, floor(x, z) + height * 0.5, z, r, height * 0.5, 0.03, key)
      })
    }
    const layout = industrial(loc.id)
      ? planIndustrial(loc, floorOf({ groundAt: ground }), parts)
      : parts
    for (const p of layout) {
      const x = loc.x + p.x * cos + p.z * sin,
        z = loc.z - p.x * sin + p.z * cos,
        y = (p.base ?? (loc.drift ? ground(loc.x, loc.z) : ground(x, z))) + p.y,
        a = yaw + (p.rotY || 0)
      if (solidLandmark(loc.id, p)) {
        // Reuse the local broad phase for narrow tree trunks and poles.
        if (p.kind === 'cyl' && p.r < 2)
          add(cells, x, y, z, p.r, p.hy, 0, 'pass')
        const d = p.hull
          ? sim.ColliderDesc.convexHull(p.hull)
          : p.kind === 'box'
            ? sim.ColliderDesc.cuboid(p.hx, p.hy, p.hz)
            : sim.ColliderDesc.cylinder(p.hy, p.r)
        list.push(
          world.createCollider(
            d
              .setTranslation(x, y, z)
              .setRotation({
                x: 0,
                y: Math.sin(a / 2),
                z: 0,
                w: Math.cos(a / 2),
              })
              .setFriction(0.42)
              .setRestitution(0.015),
          ),
        )
      } else if (p.kind === 'cyl') {
        add(cells, x, y, z, p.r, p.hy, p.r > 0.45 ? 0.044 : 0.026)
      } else {
        // Represent a horizontal rail as a row of taps at its own height.
        const r = Math.min(p.hx, p.hz),
          length = Math.max(p.hx, p.hz) - r
        const n = Math.ceil(length / r)
        for (let i = 0; i <= n; i++) {
          const u = n ? length * ((2 * i) / n - 1) : 0
          const dx = p.hx > p.hz ? u : 0,
            dz = p.hx > p.hz ? 0 : u
          add(
            cells,
            x + dx * Math.cos(a) + dz * Math.sin(a),
            y,
            z - dx * Math.sin(a) + dz * Math.cos(a),
            r,
            p.hy,
            0.032,
          )
        }
      }
    }
  }
  for (const item of items) {
    const size = finds[item.kind]
    if (size)
      add(
        cells,
        item.x,
        ground(item.x, item.z) + size[1] / 2,
        item.z,
        size[0],
        size[1] / 2,
        size[2],
      )
  }
  return list
}

// Expedition meshes are already in world coordinates. Use the true
// concave faces of the pass, never a hull spanning both sides of a bend.
export function eventContacts(g) {
  if (!g.world || !g.scenerySim) return
  const desc = g.scenerySim.ColliderDesc,
    shapes = [],
    cells = new Map()
  g.eventCells = cells
  function solid(shape) {
    shapes.push(
      g.world.createCollider(shape.setFriction(0.36).setRestitution(0.015)),
    )
  }
  return {
    wall(geo) {
      solid(
        desc.trimesh(
          geo.attributes.position.array,
          Uint32Array.from(geo.index.array),
        ),
      )
    },
    parked(p, q) {
      solid(
        desc
          .cuboid(0.99, 0.85, 2.31)
          .setTranslation(p.x, p.y - 0.09, p.z)
          .setRotation(q),
      )
    },
    post(f, x, z, h, r = 0.14, loss = 0.026) {
      const [X, Y, Z] = f(x, f.ground(x, z), z)
      add(cells, X, Y + h / 2, Z, r, h / 2, loss)
    },
    dispose() {
      if (g.eventCells === cells) g.eventCells = null
      for (const s of shapes) g.world.removeCollider(s, false)
      shapes.length = 0
      cells.clear()
    },
  }
}

const boulder = (width, height) => width >= 1.9 && height >= 0.97

// A low slab partly buried in sand can be brushed over. Measure exposed
// height along the surface normal after applying the renderer's scale.
export function seatStone(g, o, geometry, stretch, buried) {
  if (o.scale < 3.2) return
  if (!geometry.boundingBox) geometry.computeBoundingBox()
  const size = geometry.boundingBox.getSize(new Vector3())
  if (
    !boulder(
      Math.max(size.x, size.z) * o.scale,
      (size.y * stretch - buried) * o.scale,
    )
  )
    return
  // Keep the timed racing line clear visually as well as physically.
  const hunt =
    g.challenge?.id === 'roam' ||
    globalThis.window?.Desert?.challenge === 'roam'
  if (
    inCorridor(g.settings.region, o.x, o.z, 1.3) ||
    (hunt && onTrail(g.settings.region, o.x, o.z)) ||
    globalThis.window?.Desert?.delivery?.onLane?.(o.x, o.z, 1.3)
  ) {
    o.scale = 1.7
    return
  }
  o.boulder = true
}

// The large loose rocks are streamed in the same 3 x 3 cells as brush.
// Only create a hull on entry or after reseating, and drop it on exit.
function stoneHulls(g) {
  const active = new Map(),
    point = new Vector3()
  let frame = 0
  function keep(o) {
    const current = active.get(o)
    if (current && current.version === o.version) {
      current.frame = frame
      return true
    }
    const pos = g.scatter.meshes.rock.geometry.attributes.position
    const vertices = new Float32Array(3 * Math.ceil(pos.count / 5))
    for (let j = 0, i = 0; j < pos.count; j += 5, i += 3)
      point
        .fromBufferAttribute(pos, j)
        .applyMatrix4(o.pose)
        .toArray(vertices, i)
    const hull = g.scenerySim.ColliderDesc.convexHull(vertices)
    if (!hull) return false
    if (current) g.world.removeCollider(current.body, false)
    const body = g.world.createCollider(
      hull.setFriction(0.46).setRestitution(0.02),
    )
    active.set(o, { body, frame, version: o.version })
    return true
  }
  function end() {
    if (active.size)
      for (const [o, s] of active)
        if (s.frame !== frame) {
          g.world.removeCollider(s.body, false)
          active.delete(o)
        }
    frame++
  }
  return { keep, end }
}
export function rockContact(g, matrix, scale, height) {
  if (boulder(scale, height)) return true
  const e = matrix.elements,
    half = height * 0.5
  add(
    layer(g.landmarkColliders),
    e[12],
    e[13] + 0.2 * scale + half,
    e[14],
    0.41 * scale,
    half,
    0.049,
  )
  return false
}

// Rock vertices are already in world space. Use the entire footprint,
// including ledges. On a phone, keep only the sampled points for distant
// rocks until the driver approaches. A collider joins the region's owner
// list exactly once and keeps its handle when the driver circles back.
export function rockActivity(g, sim, mobile = false) {
  const owner = g.landmarkColliders
  const rocks = [],
    pending = []
  const box = new Box3()
  let lastX = Infinity,
    lastZ = Infinity

  function install(rock) {
    const desc = sim.ColliderDesc.convexHull(rock.points)
    const collider = g.world.createCollider(
      desc.setFriction(0.72).setRestitution(0.04),
    )
    owner.push(collider)
    rock.collider = collider
    rock.points = null
  }

  return {
    rocks,
    add(points) {
      const { min, max } = box.setFromArray(points)
      const rock = {
        points,
        collider: null,
        left: min.x,
        right: max.x,
        front: min.z,
        back: max.z,
        active: true,
        distance: 0,
      }
      if (!mobile) install(rock)
      rocks.push(rock)
      return rock
    },
    update({ x, z }) {
      // Region changes remove the old colliders before the next field draw.
      if (g.landmarkColliders !== owner) return
      const moved = (x - lastX) ** 2 + (z - lastZ) ** 2
      if (moved < 16 ** 2) {
        // Build at most one approaching hull per tick outside the live
        // radius. A warp always installs every required hull immediately.
        const rock = pending.pop()
        if (rock) {
          install(rock)
          rock.collider.setEnabled(false)
        }
        return
      }
      const initial = lastX === Infinity
      lastX = x
      lastZ = z
      pending.length = 0
      let changed = false
      for (const rock of rocks) {
        const dx = Math.max(0, rock.left - x, x - rock.right)
        const dz = Math.max(0, rock.front - z, z - rock.back)
        const distance = dx * dx + dz * dz
        // At least 128 m of approach, with a wider exit to avoid toggling
        // when drifting back and forth on the same ridge.
        const near = distance <= (rock.active ? 184 : 144) ** 2
        if (!rock.collider) {
          if (near) {
            install(rock)
            changed = true
          } else if (!initial && distance <= 200 ** 2) {
            rock.distance = distance
            pending.push(rock)
          }
        } else if (near !== rock.active) {
          rock.collider.setEnabled(near)
          changed = true
        }
        rock.active = near
      }
      if (pending.length > 1) pending.sort((a, b) => b.distance - a.distance)
      // Normal driving refreshes queries in the next world step. After a
      // warp the suspension may need a newly enabled rock immediately.
      if (changed && moved > 96 ** 2)
        g.world.queryPipeline.update(g.world.colliders)
    },
  }
}

// The regular traffic shares the visible cars' existing kinematic bodies.
// Sprint opponents use the race clock and their own fixed-step bodies.
export function syncTraffic(g, event = window.Desert.eventGround) {
  if (g.choosing || g.extreme.destroyed || g.photo.active) return
  const pairs = g.extremeCollisions
  if (g.lap || event) {
    if (pairs.proxies.size) pairs.clear()
    return
  }
  const sources = g
    .impactSources()
    .filter(
      (s) =>
        s.name === 'day' ||
        s.name === 'night' ||
        (g.extreme.enabled && s.name === 'camels'),
    )
  pairs.sync(sources, g.curPos)
}

const widths = { moto: 0.34, buggy: 0.87, pickup: 1.03, wagon: 1 }
const lengths = { moto: 1.02, buggy: 1.69, pickup: 2.49, wagon: 2.26 }
export function sceneryResponse(g) {
  const car = g.vehicle,
    stones = stoneHulls(g)
  let previous = new Set(),
    next = new Set(),
    allowance = 0.06,
    peak = 0
  let x, y, z, halfX, halfZ
  let xx, xy, xz, yx, yy, yz, zx, zy, zz
  const stats = { hits: 0, loss: 0, knock: 0, rustle: 0 }
  let lastSpeed = 0
  const warp = car.warpTo.bind(car)
  car.warpTo = (...args) => {
    stones.end()
    g.carContacts?.reset()
    previous.clear()
    next.clear()
    allowance = 0.06
    lastSpeed = stats.loss = stats.knock = stats.rustle = 0
    return warp(...args)
  }
  // Project each short upright cylinder onto the moving chassis axes.
  // Include the tyre envelope, so a banked car still brushes ground cover.
  function touch(key, X, Y, Z, r, h, loss) {
    const a = X - x,
      b = Y - y,
      c = Z - z
    if (a * a + c * c > 36) return
    const up = a * yx + b * yy + c * yz,
      reach = h * Math.abs(yy) + r * Math.sqrt(Math.max(0, 1 - yy * yy))
    if (up - reach > 0.82 || up + reach < -1.21) return
    const side = Math.max(
      0,
      Math.abs(a * xx + b * xy + c * xz) - halfX - h * Math.abs(xy),
    )
    const fore = Math.max(
      0,
      Math.abs(a * zx + b * zy + c * zz) - halfZ - h * Math.abs(zy),
    )
    if (side * side + fore * fore > r * r) return
    next.add(key)
    if (!previous.has(key)) peak = Math.max(peak, loss)
  }
  function cellsNear(cells) {
    if (!cells) return
    const i = bucket(x),
      j = bucket(z)
    for (let a = i - 1; a <= i + 1; a++)
      for (let b = j - 1; b <= j + 1; b++) {
        const group = cells.get(cellId(a, b))
        if (group)
          for (const p of group)
            if (p.contact === 'pass') skim(p, p.x, p.y, p.z, p.r, p.h)
            else touch(p.contact ?? p, p.x, p.y, p.z, p.r, p.h, p.loss)
      }
  }
  let candidate = null,
    lastPass = null,
    lock = 0,
    hot = false
  function skim(key, X, Y, Z, r, h) {
    if (!hot || candidate || key === lastPass || Math.abs(Y - y) > h + 0.7)
      return
    const dx = X - x,
      dz = Z - z
    const along = dx * zx + dz * zz,
      gap = Math.abs(dx * xx + dz * xz) - halfX - r
    if (Math.abs(along) < 0.65 && gap > 0.12 && gap < 1.14) candidate = key
  }
  function cover(o) {
    const m = o.mat || o.pose
    if (!m) return
    const e = m.elements,
      type = o.type || o.species
    const pool = g.waterline
    if (pool && irrigated(pool, e[12], e[14])) return
    if (o.boulder && stones.keep(o)) {
      skim(o, e[12], e[13], e[14], 0.45 * (o.width || o.scale), 2)
      return
    }
    const w =
      o.width ||
      o.scale *
        (type === 'rock'
          ? 0.59
          : type === 'gravel'
            ? 0.35
            : type === 'grass'
              ? 0.72
              : 0.94)
    const rock =
      type === 'shale' ||
      type === 'scree' ||
      type === 'rock' ||
      type === 'gravel'
    const grass = type === 'seed' || type === 'grass'
    const h = w * (rock ? 0.25 : grass ? 0.34 : 0.41)
    touch(
      o,
      e[12],
      e[13] + h,
      e[14],
      w * (grass ? 0.24 : 0.4),
      h,
      rock ? Math.min(0.05, 0.009 + w * 0.031) : grass ? 0.007 : 0.022,
    )
  }
  function actors(group, loss, offset) {
    if (!(group?.group || group?.mesh)?.visible) return
    for (const a of group.impacts.actors)
      if (a.active && !a.down)
        touch(
          offset + a.id,
          a.x,
          a.y,
          a.z,
          Math.min(a.halfX, 0.5),
          a.halfY,
          loss,
        )
  }
  function step(dt) {
    const p = g.curPos,
      q = g.curQuat,
      body = g.settings.vehicle.body
    x = p.x
    y = p.y
    z = p.z
    halfX = widths[body] || 1
    halfZ = lengths[body] || 2.2
    xx = 1 - 2 * (q.y * q.y + q.z * q.z)
    xy = 2 * (q.x * q.y + q.w * q.z)
    xz = 2 * (q.x * q.z - q.w * q.y)
    yx = 2 * (q.x * q.y - q.w * q.z)
    yy = 1 - 2 * (q.x * q.x + q.z * q.z)
    yz = 2 * (q.y * q.z + q.w * q.x)
    zx = 2 * (q.x * q.z + q.w * q.y)
    zy = 2 * (q.y * q.z - q.w * q.x)
    zz = 1 - 2 * (q.x * q.x + q.y * q.y)
    next.clear()
    peak = stats.loss = 0
    // Preserve a contact for an audio frame even when several physics ticks
    // run together. Only abrupt deceleration produces a heavy chassis knock.
    const speedKph = car.telemetry.speedKph
    const drop = lastSpeed - speedKph
    stats.knock = Math.max(
      0,
      stats.knock - dt * 3,
      drop > 16 ? Math.min(1, drop / 52) : 0,
    )
    stats.rustle = Math.max(0, stats.rustle - dt * 4)
    lastSpeed = speedKph
    lock = Math.max(0, lock - dt)
    hot =
      !lock &&
      speedKph > 56 &&
      g.lines?.enabled &&
      !g.challenge &&
      g.settings.duneBash &&
      !car.telemetry.airborne &&
      car.telemetry.forwardSpeed > 12 &&
      !g.wear?.cool
    candidate = null
    if (hot)
      for (const { actor: a } of g.extremeCollisions.proxies.values())
        if (a.kind === 'vehicle')
          skim(a, a.x, a.y, a.z, a.halfX || 1, a.halfY || 1)
    cellsNear(layers.get(g.landmarkColliders))
    cellsNear(g.eventCells)
    g.visitCover?.(x, z, cover)
    if (!g.lap && !g.eventCells && g.scatter?.group.visible) {
      g.scatter.visitNearby?.(x, z, cover)
      actors(g.birds, 0.008, 1000)
      actors(g.wildlife, 0.023, 2000)
      if (!g.extreme.enabled) actors(g.camels, 0.048, 3000)
    }
    stones.end()
    if (candidate && !peak && drop < 5) {
      lock = 2.3
      lastPass = candidate
      g.skillLine.closeCall()
    }
    if (g.gatePosts)
      for (const p of g.gatePosts)
        touch(p.seed, p.x, p.y + 2.67, p.z, 0.105, 2.75, 0.022)
    const old = previous
    previous = next
    next = old
    // A cluster costs at most 6% initially, then 5% per second even
    // through dense undergrowth. Do not drain speed while inside a prop.
    allowance = Math.min(0.06, allowance + dt * 0.05)
    if (!peak || allowance < 0.001) return
    const v = car.body.linvel(),
      speed = Math.hypot(v.x, v.z)
    if (speed < 1.5) return
    const amount = Math.min(peak, allowance) * Math.min(1, (speed - 1.5) / 4)
    allowance -= amount
    stats.loss = amount
    const intensity = Math.min(1, speed / 16)
    if (peak >= 0.025)
      stats.knock = Math.max(stats.knock, amount * 10 * intensity)
    else stats.rustle = Math.max(stats.rustle, amount * 29 * intensity)
    stats.hits++
    car.body.setLinvel(
      { x: v.x * (1 - amount), y: v.y, z: v.z * (1 - amount) },
      true,
    )
  }
  step.stats = stats
  return step
}
