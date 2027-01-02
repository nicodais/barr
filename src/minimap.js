import { gates, wadi } from './wadi.js'
import { desertEdge } from './gameplay/world.js'

const tau = Math.PI * 2
const gold = '#ffb94e',
  mint = '#63f3cd',
  ink = '#11191e',
  white = '#fffaf0'
const size = 128

// Keep the HUD footprint and marker sizes fixed. At maximum speed even
// the wider free-roam view fits inside the moving 1,024 m relief atlas.
export function mapRange(route, speed) {
  return (
    (route?.radius || 275) * 1.16 * (1 + Math.min(45, Math.abs(speed)) * 0.0065)
  )
}

// Game north is +Z. From behind a car driving north, -X is on the right.
// Keep this frame independent of the chase camera's roll, orbit and shake.
export function orient(f, frame) {
  const n = Math.hypot(f.x, f.z)
  if (n > 0.01) {
    frame.x = f.x / n
    frame.z = f.z / n
  }
  return frame
}
export function project(p, car, f, scale, out) {
  const dx = (p.x - car.x) * scale,
    dz = (p.z - car.z) * scale
  out.x = f.x * dz - f.z * dx
  out.y = -f.x * dx - f.z * dz
  return out
}

// Cache course samples separately from the changing gate index. A new
// region, event, reset or Wadi lap must never leave an old target visible.
export function chart(course) {
  if (!course) return null
  if (course === wadi)
    return {
      path: sample(wadi.length, (s) => wadi.point(s)),
      gates: gates.map((g) => wadi.point(g.s)),
      radius: 105,
    }
  if (course.at)
    return {
      path: sample(course.length, (s) => course.at(s)),
      gates: Array.from({ length: course.gates }, (_, i) =>
        course.at((i * course.length) / course.gates),
      ),
      radius: 154,
    }
  if (course.point)
    return {
      path: sample(course.length, (s) => course.point(s)),
      gates: course.gates,
      radius: 165,
    }
  return {
    path: [{ x: course.x, z: course.z }, ...course.gates],
    gates: course.gates,
    radius: 192,
  }
}
function sample(length, at) {
  const n = Math.ceil(length / 6)
  return Array.from({ length: n + 1 }, (_, i) => at((i * length) / n))
}
export function courseFor(g) {
  return (
    g.expedition?.run?.course ||
    g.sprint?.run?.course ||
    (g.karak?.route ? wadi : g.lap?.course)
  )
}
export function targetFor(g, route, pois, p) {
  if (g.karak?.run?.delivery) return g.karak.run.target
  if (route) {
    if (g.expedition?.run) return g.expedition.run.target
    if (g.sprint?.run) return g.sprint.run.target
    if (g.karak?.route)
      return route.gates[g.karak.route.next % route.gates.length]
    const lap = g.lap
    return route.gates[lap.lap ? (lap.gate + 1) % route.gates.length : 0]
  }
  const hunt = g.challenge?.run
  if (hunt?.spots) return hunt.spots[hunt.target]
  if (g.karak || g.challenge) return null
  let nearest = Infinity,
    target = null
  for (const place of pois) {
    if (g.progress.discovered.has(place.id)) continue
    const d = (place.x - p.x) ** 2 + (place.z - p.z) ** 2
    if (d < nearest) {
      nearest = d
      target = place
    }
  }
  return target
}

// Reuse the height atlas already sampled for dune lighting. This is a
// small shaded relief, not a second render of the 3D world. Missing
// streamed tiles get the same background as the outside of the map.
export function relief(h, n, rgba, first = 0, end = size) {
  for (let j = first, k = first * size * 4; j < end; j++) {
    const row = Math.floor((j * n) / size) * n
    for (let i = 0; i < size; i++, k += 4) {
      const a = row + Math.floor((i * n) / size),
        y = h[a]
      let tone = 0
      if (y > -900) {
        const b = i && h[a - 1] > -900 ? h[a - 1] : y
        const c = j && h[a - n] > -900 ? h[a - n] : y
        const band = Math.abs(y - 12 * Math.round(y / 12))
        tone =
          Math.max(-16, Math.min(40, 7 + (2 * y - b - c) * 13)) +
          (band < 0.85 ? 15 : 0)
      }
      rgba[k] = 38 + tone
      rgba[k + 1] = 48 + tone
      rgba[k + 2] = 51 + tone * 0.91
      rgba[k + 3] = 255
    }
  }
}

export function minimap(g, mobile, tr) {
  const canvas = document.createElement('canvas')
  canvas.className = 'mini-map'
  canvas.width = canvas.height = mobile ? 192 : 320
  canvas.dir = 'ltr'
  canvas.setAttribute('role', 'img')
  canvas.setAttribute(
    'aria-label',
    tr('Minimap · vehicle heading up', 'خريطة مصغرة · اتجاه المركبة لأعلى'),
  )
  const ctx = canvas.getContext('2d')
  const tile = document.createElement('canvas')
  tile.width = tile.height = size
  const layer = tile.getContext('2d', { alpha: false })
  if (!ctx || !layer) return null
  const pixels = layer.createImageData(size, size)
  document.getElementById('ui').append(canvas)
  const f = { x: 0, z: 1 },
    q = { x: 0, y: 0 }
  const trail = new Float32Array(128)
  let used = 0,
    tail = 0,
    originX,
    originZ,
    nextX,
    nextZ,
    extent,
    heights,
    n
  let painted = 0,
    queued = false,
    dirty = false,
    fresh = false,
    cooldown = 0,
    clock = 0
  let oldCourse,
    route,
    previousRegion,
    lastX = Infinity,
    lastZ = Infinity
  let oldFx = 0,
    oldFz = 0,
    lastTarget,
    idle = 0,
    speed = 0
  function bind(data, width, step, area) {
    const x = area.x + step * 0.5,
      z = area.y + step * 0.5
    if (x !== nextX || z !== nextZ) {
      // On a normal crossing the old map still covers the view. Keep it
      // registered to its own coordinates while the new one is shaded in
      // strips. Teleports and region switches must be ready immediately.
      const p = g.renderPos
      const overlap = extent / 2 - 1.04 * mapRange(route, speed)
      fresh =
        !mobile ||
        !extent ||
        extent !== step * width ||
        previousRegion !== g.settings.region ||
        Math.abs(p.x - originX - extent / 2) >= overlap ||
        Math.abs(p.z - originZ - extent / 2) >= overlap
      painted = 0
      queued = false
      cooldown = 0
    }
    nextX = x
    nextZ = z
    extent = step * width
    heights = data
    n = width
    // Publish a completed image even if another terrain tile arrives
    // before the last strip. Refresh that tile in the following pass.
    if (painted) queued = true
    dirty = true
  }
  const dot = (x, y, r, fill) => {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, tau)
    ctx.fillStyle = fill
    ctx.fill()
  }
  const line = (width, color) => {
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.stroke()
  }
  // Upright landmark silhouettes are authored in the same local space
  // as the player arrow. Only the active destination needs a full badge.
  const palm = new Path2D(
    'M-1 9Q3 2 0 -5M-8 2Q-7 -5 0 -5Q6 -7 9 0M-2 -4Q-6 -10 -9 -6M1 -4Q2 -10 7 -9M0 -4Q5 -4 5 2M0 -4Q-3 -4 -4 1',
  )
  const cup = new Path2D(
    'M-8 -3H5V1Q5 7 -1 7Q-8 7 -8 1ZM5 -2Q12 -2 8 2L5 3M-7 9H6M-4 -6L-3 -9M1 -6L2 -9',
  )
  const tower = new Path2D(
    'M-7 8L-6 -3L-8 -4V-8H-4V-5H-2V-8H2V-5H4V-8H8V-4L6 -3L7 8ZM0 8V2',
  )
  const peaks = new Path2D('M-10 7L-2 -8L3 1L6 -3L11 7ZM-5 -2L-2 0L1 -2')
  const rig = new Path2D('M-7 9L0 -9L7 9M-7 9L4 0H-4L7 9M-6 -4H6')
  const flag = new Path2D('M-6 9V-8L9 -4L-6 0')
  const glyphs = {
    almadam: new Path2D('M-9 8V-5H2V8H-9M-5 8V1H-2V8M2-2H9V8H2M-10-8H3M5 1H6'),
    camelrock: new Path2D(
      'M-10 7L-8 0L-6-4L-1-6L3 0L6-7L10-4L7-2L6 7ZM-6 3L1 1',
    ),
    falaj: palm,
    ghaf: palm,
    oasis: palm,
    watchtower: tower,
    tomb: tower,
    teastand: cup,
    coffeehearth: cup,
    majlis: cup,
    famousdune: peaks,
    fossilbed: peaks,
    oilwell: rig,
    pylons: rig,
  }
  const marker = (x, y, found) => {
    dot(x, y, 6, ink)
    dot(x, y, 4.3, found ? '#81e0cf' : white)
    if (found) dot(x, y, 2.3, ink)
  }
  function driveLine(p, scale) {
    if (!used || (p.x - trail[tail]) ** 2 + (p.z - trail[tail + 1]) ** 2 > 36) {
      if ((p.x - trail[tail]) ** 2 + (p.z - trail[tail + 1]) ** 2 > 2500)
        used = 0
      tail = (tail + 2) % trail.length
      trail[tail] = p.x
      trail[tail + 1] = p.z
      used = Math.min(used + 1, trail.length / 2)
    }
    if (used < 2) return
    ctx.beginPath()
    ctx.moveTo(0, 0)
    for (let i = 0; i < used; i++) {
      const j = (tail - 2 * i + trail.length) % trail.length
      ctx.lineTo((trail[j] - p.x) * scale, (trail[j + 1] - p.z) * scale)
    }
    line(5, '#0f171a88')
    line(2.4, '#e2e2d8ab')
  }
  function drawRoute(p, scale) {
    ctx.beginPath()
    for (let i = 0; i < route.path.length; i++) {
      const a = route.path[i]
      const x = (a.x - p.x) * scale,
        z = (a.z - p.z) * scale
      if (i === 0) ctx.moveTo(x, z)
      else ctx.lineTo(x, z)
    }
    line(14, ink)
    line(10, '#bbb7a5')
    line(5.6, '#ef652c')
    for (const gate of route.gates) {
      const x = (gate.x - p.x) * scale,
        z = (gate.z - p.z) * scale
      if (x * x + z * z < 90 * 90) {
        dot(x, z, 5, ink)
        dot(x, z, 3.2, white)
      }
    }
  }
  function aim(target, p, scale) {
    const tint = target.cafe ? mint : gold
    project(target, p, f, scale, q)
    const d = Math.hypot(q.x, q.y)
    if (d < 12) return
    ctx.save()
    ctx.rotate(Math.atan2(q.x, -q.y))
    // Reserve a gap when the target and north share a bearing.
    const north = (q.x * f.x - q.y * f.z) / d
    const edge = north > 0.955 ? 62 : 75
    const limit = Math.min(edge, d)
    if (!route) {
      ctx.beginPath()
      ctx.moveTo(0, -11)
      ctx.lineTo(0, -limit)
      ctx.setLineDash([5, 5])
      line(2.8, tint)
      ctx.setLineDash([])
      if (d > 30) {
        ctx.translate(0, -Math.min(d, edge - 5))
        if (d > edge) {
          ctx.beginPath()
          ctx.moveTo(-9, -9)
          ctx.lineTo(0, -21)
          ctx.lineTo(9, -9)
          line(5, ink)
          ctx.fillStyle = tint
          ctx.fill()
        }
        ctx.rotate(-Math.atan2(q.x, -q.y))
        dot(0, 0, 16, ink)
        dot(0, 0, 13.5, tint)
        ctx.strokeStyle = ink
        ctx.lineWidth = 2.7
        ctx.stroke(glyphs[target.id] || flag)
        ctx.restore()
        return
      }
    }
    ctx.translate(0, -limit)
    ctx.beginPath()
    if (d > 79) {
      ctx.moveTo(0, -10)
      ctx.lineTo(9, 6)
      ctx.lineTo(0, 3)
      ctx.lineTo(-9, 6)
    } else {
      ctx.moveTo(0, -9)
      ctx.lineTo(8, 0)
      ctx.lineTo(0, 9)
      ctx.lineTo(-8, 0)
    }
    ctx.closePath()
    line(5, ink)
    ctx.fillStyle = tint
    ctx.fill()
    if (d <= 79) dot(0, 0, 3, ink)
    ctx.restore()
  }
  function draw(p, scale, pois, target) {
    const px = canvas.width / 200
    ctx.setTransform(px, 0, 0, px, 100 * px, 100 * px)
    ctx.clearRect(-100, -100, 200, 200)
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    dot(0, 0, 100, '#16191ade')
    dot(0, 0, 95, '#263033')
    ctx.save()
    ctx.clip()
    ctx.transform(-f.z, -f.x, f.x, -f.z, 0, 0)
    if (heights)
      ctx.drawImage(
        tile,
        (originX - p.x) * scale,
        (originZ - p.z) * scale,
        extent * scale,
        extent * scale,
      )
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2)
      ctx.beginPath()
      ctx.moveTo(0, -95)
      ctx.lineTo(0, -84)
      line(2.2, '#ffffff96')
    }
    const field = g.desertField
    const reach = Math.max(Math.abs(p.x), Math.abs(p.z))
    if (field && !route && reach + 95 / scale > desertEdge) {
      // The square is in world space, so the warning follows the actual
      // boundary even when the player is drifting towards a corner.
      ctx.beginPath()
      ctx.rect(
        (-desertEdge - p.x) * scale,
        (-desertEdge - p.z) * scale,
        2 * desertEdge * scale,
        2 * desertEdge * scale,
      )
      line(6, ink)
      line(3, '#ff8353')
    }
    if (route) drawRoute(p, scale)
    else {
      const relic = g.relic
      if (relic?.visible && relic.position.distanceToSquared(p) < 10000) {
        const x = (relic.position.x - p.x) * scale,
          z = (relic.position.z - p.z) * scale
        dot(x, z, 6, ink)
        dot(x, z, 4, '#ee7a47')
      }
      const trail = g.bestTrail?.path
      if (trail && g.settings.duneBash && !g.challenge) {
        ctx.beginPath()
        for (let i = 0; i < trail.length; i += 8) {
          const x = (trail[i + 1] - p.x) * scale,
            z = (trail[i + 3] - p.z) * scale
          if (!i) ctx.moveTo(x, z)
          else ctx.lineTo(x, z)
        }
        line(2.1, '#74f6ffad')
      }
      driveLine(p, scale)
      const hunt = g.challenge?.run
      if (hunt?.gold && !hunt.gotGold) {
        const x = (hunt.gold.x - p.x) * scale,
          z = (hunt.gold.z - p.z) * scale
        const factor = Math.min(1, 83 / Math.max(1, Math.hypot(x, z)))
        dot(x * factor, z * factor, 8, ink)
        dot(x * factor, z * factor, 5.6, '#ffd824')
      }
      const delivery = g.karak?.run?.delivery
      const places = delivery ? g.karak.run.cafes : hunt?.spots || pois
      for (let i = 0; i < places.length; i++) {
        const place = places[i]
        if (place === target) continue
        const x = (place.x - p.x) * scale,
          z = (place.z - p.z) * scale
        const r2 = x * x + z * z
        if (delivery) {
          if (r2 > 15 * 15 && r2 < 86 * 86) {
            dot(x, z, 6, ink)
            dot(x, z, 4.5, target?.cafe ? '#b8c5c4' : mint)
          }
          continue
        }
        const found = hunt?.spots
          ? hunt.has(i)
          : g.progress.discovered.has(place.id)
        if (r2 < 84 * 84) marker(x, z, found)
        else if (!found && r2 < 180 * 180) {
          // Beyond the dial, a short tick gives a bearing without showing
          // a landmark at a false distance.
          const r = 1 / Math.sqrt(r2)
          ctx.beginPath()
          ctx.moveTo(x * r * 85, z * r * 85)
          ctx.lineTo(x * r * 92, z * r * 92)
          line(7, ink)
          line(4.5, white)
        }
      }
    }
    for (const proxy of g.extremeCollisions.proxies.values()) {
      const a = proxy.actor
      if (a.kind === 'vehicle') {
        const x = (a.x - p.x) * scale,
          z = (a.z - p.z) * scale
        if (x * x + z * z < 88 * 88) dot(x, z, 3.3, '#c7f2ff')
      }
    }
    const pack = g.sprint?.pack
    if (pack?.racing)
      for (const { position: a } of pack.samples) {
        const x = (a.x - p.x) * scale,
          z = (a.z - p.z) * scale
        if (x * x + z * z < 88 * 88) {
          dot(x, z, 6, ink)
          dot(x, z, 4, '#68e8ff')
        }
      }
    ctx.restore()
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.arc(0, 0, 85, -2.07, -1.07)
    ctx.fillStyle = '#fff8d919'
    ctx.fill()
    if (field && !route && !g.challenge && !g.karak && reach > 550) {
      // Small, upright summit symbols leave the active POI pointer alone.
      for (const summit of field.peaks) {
        project(summit, p, f, scale, q)
        const d = Math.hypot(q.x, q.y)
        if (d < 16 || d > 203) continue
        const r = Math.min(1, 82 / d)
        ctx.save()
        ctx.translate(q.x * r, q.y * r)
        ctx.scale(d > 82 ? 0.62 : 0.86, d > 82 ? 0.62 : 0.86)
        ctx.lineWidth = 5
        ctx.strokeStyle = ink
        ctx.stroke(peaks)
        ctx.lineWidth = 2.4
        ctx.strokeStyle = gold
        ctx.stroke(peaks)
        ctx.restore()
      }
    }
    if (target) aim(target, p, scale)
    // Keep north upright in screen space even when the car rolls.
    const nx = 87 * f.x,
      ny = -87 * f.z
    dot(nx, ny, 12, ink)
    // Avoid setting a canvas font here. Resolving the font after speed
    // and timer writes otherwise forces a style flush during the draw.
    ctx.beginPath()
    ctx.moveTo(nx - 4, ny + 5.5)
    ctx.lineTo(nx - 4, ny - 5.5)
    ctx.lineTo(nx + 4, ny + 5.5)
    ctx.lineTo(nx + 4, ny - 5.5)
    line(2.6, white)
    ctx.beginPath()
    ctx.moveTo(0, -14)
    ctx.lineTo(10, 11)
    ctx.lineTo(0, 7)
    ctx.lineTo(-10, 11)
    ctx.closePath()
    line(6, ink)
    ctx.fillStyle = white
    ctx.fill()
  }
  function update(dt, pois, opening = false) {
    if (
      (g.choosing && !opening) ||
      g.paused ||
      g.photo.active ||
      g.highlights?.active ||
      document.hidden
    )
      return
    clock += dt
    idle += dt
    cooldown -= dt
    // The relief layer is static between atlas changes. Build it in
    // strips while the car marker keeps moving, and publish atomically.
    if (mobile && dirty && !fresh && cooldown <= 0 && painted < size) {
      const end = Math.min(size, painted + 32)
      relief(heights, n, pixels.data, painted, end)
      painted = end
    }
    if (!fresh && clock < (mobile ? 1 / 15 : 1 / 24) && lastX !== Infinity)
      return
    const p = g.renderPos
    const course = courseFor(g)
    if (course !== oldCourse || previousRegion !== g.settings.region) {
      route = chart(course)
      oldCourse = course
      previousRegion = g.settings.region
      fresh = true
      used = 0
    }
    orient(g.forward, f)
    const target = targetFor(g, route, pois, p)
    speed +=
      (Math.min(45, Math.abs(g.vehicle.telemetry.speed)) - speed) *
      Math.min(1, clock * 3.2)
    clock = 0
    if (dirty && (fresh || (cooldown <= 0 && (!mobile || painted === size)))) {
      if (painted < size) relief(heights, n, pixels.data, painted)
      layer.putImageData(pixels, 0, 0)
      originX = nextX
      originZ = nextZ
      dirty = queued
      queued = false
      painted = 0
      fresh = true
      cooldown = 0.45
    }
    if (
      !fresh &&
      idle < 0.35 &&
      lastTarget === target &&
      (p.x - lastX) ** 2 + (p.z - lastZ) ** 2 < 0.12 &&
      Math.abs(f.x - oldFx) + Math.abs(f.z - oldFz) < 0.007
    )
      return
    idle = 0
    fresh = false
    lastX = p.x
    lastZ = p.z
    oldFx = f.x
    oldFz = f.z
    lastTarget = target
    draw(p, 92 / mapRange(route, speed), pois, target)
  }
  return { bind, update }
}
