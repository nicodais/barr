// A non-colliding pace car for the best banked line in each region.
// Sample at 8 Hz, recording only position and orientation. A new drive
// anywhere else on the map has no ghost, even if the player resets.
import {
  BufferGeometry,
  Float32BufferAttribute,
  LineBasicMaterial,
  LineSegments,
  Quaternion,
} from 'three/webgpu'

export function ghostShape(body) {
  const bike = body === 'moto',
    buggy = body === 'buggy',
    truck = body === 'pickup'
  const width = bike ? 0.26 : buggy ? 0.84 : 0.97
  const length = bike ? 1 : buggy ? 1.51 : truck ? 2.43 : 2.27
  const segments = []
  const edge = (a, b) => segments.push(...a, ...b)
  const rings = [
    [-1, 0.9, -0.19, 0.31],
    [-0.86, 1, -0.32, 0.38],
    [0.79, 1, -0.32, 0.38],
    [1, 0.9, -0.16, 0.24],
  ]
  const roof = [truck ? -0.26 : -0.9, 0.35]
  for (const s of [-1, 1]) {
    const side = (z, y, w = 1) => [s * width * w, y, z * length]
    const corners = rings.map(([z, w, y, h]) => [side(z, y, w), side(z, h, w)])
    for (let i = 0; i < 4; i++) {
      const [a, b] = corners[i]
      if (!i || i === 3) {
        edge(a, b)
        if (s === 1) for (const p of [a, b]) edge(p, [-p[0], p[1], p[2]])
      }
      if (i) for (let k = 0; k < 2; k++) edge(corners[i - 1][k], corners[i][k])
    }
    if (!bike) {
      const top = buggy ? 0.8 : 1.02
      const a = side(roof[0] + 0.08, top, 0.81),
        b = side(0.17, top, 0.8)
      edge(side(roof[0], 0.38), a)
      edge(a, b)
      edge(b, side(0.52, 0.36))
      if (s === 1) for (const p of [a, b]) edge(p, [-p[0], p[1], p[2]])
    }
    for (const z of [-0.64, 0.64]) {
      const point = (i) =>
        side(
          z + (0.406 * Math.cos((i * Math.PI) / 6)) / length,
          -0.334 + 0.406 * Math.sin((i * Math.PI) / 6),
          bike ? 0.25 : 1.02,
        )
      for (let i = 0; i < 12; i++) edge(point(i), point(i + 1))
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(segments, 3))
  return new LineSegments(
    geometry,
    new LineBasicMaterial({
      color: 0x77f6ff,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
    }),
  )
}
export function bestTrail(g, panel, tr) {
  const key = 'shamal.ghost.1.'
  const samples = new Float32Array(8 * 256)
  const q = new Quaternion()
  let area = '',
    last = -1,
    size = 0,
    next = 0,
    previous = null,
    enabled = true,
    inside = false,
    start = -1,
    index = 0,
    shape = null
  const toggle = document.createElement('button')
  toggle.className = 'line-toggle personal-trail'
  toggle.type = 'button'
  panel.append(toggle)
  try {
    enabled = localStorage.getItem(key + 'show') !== 'off'
  } catch {}
  const read = () => {
    toggle.setAttribute('aria-pressed', String(enabled))
    toggle.textContent =
      tr('Best ghost · ', 'شبح أفضل جولة · ') +
      (enabled ? tr('On', 'مفعّل') : tr('Off', 'متوقف'))
  }
  toggle.onclick = () => {
    enabled = !enabled
    if (!enabled && shape) {
      shape.visible = false
      start = -1
      inside = false
    }
    read()
    try {
      localStorage.setItem(key + 'show', enabled ? 'on' : 'off')
    } catch {}
  }
  read()
  const install = (record) => {
    if (
      !record ||
      !Array.isArray(record.path) ||
      record.path.length < 32 ||
      record.path.length > samples.length ||
      record.path.length % 8 ||
      !record.path.every(Number.isFinite)
    )
      return
    previous = record.path
    shape = ghostShape(record.body)
    shape.visible = false
    g.rig.scene.add(shape)
  }
  function clear() {
    if (shape) {
      shape.removeFromParent()
      shape.geometry.dispose()
      shape.material.dispose()
    }
    previous = shape = null
    inside = false
    start = -1
    size = 0
  }
  function load(region) {
    clear()
    area = region
    try {
      install(JSON.parse(localStorage.getItem(key + area)))
    } catch {}
  }
  function sample(region, line) {
    if (area !== region) load(region)
    const t = line.time
    if (line.points) {
      if (last !== line.started) {
        last = line.started
        size = 0
        next = t
      }
      if (t >= next && size < samples.length) {
        const p = g.curPos,
          r = g.curQuat
        samples[size++] = t - line.started
        samples[size++] = p.x
        samples[size++] = p.y
        samples[size++] = p.z
        samples[size++] = r.x
        samples[size++] = r.y
        samples[size++] = r.z
        samples[size++] = r.w
        next = t + 0.125
      }
    }
    if (!previous) return
    shape.visible = false
    const p = g.curPos,
      d = (p.x - previous[1]) ** 2 + (p.z - previous[3]) ** 2
    if (
      !enabled ||
      g.extreme.destroyed ||
      g.photo.active ||
      g.highlights?.active
    ) {
      start = -1
      return
    }
    if (!inside && d < 81 && g.vehicle.telemetry.speedKph > 12) {
      start = t
      index = 0
      inside = true
    }
    if (d > 400) inside = false
    if (start < 0) return
    const dt = t - start
    while (index + 8 < previous.length && previous[index + 8] <= dt) index += 8
    if (index + 8 >= previous.length) {
      start = -1
      return
    }
    const blend = Math.max(
      0,
      Math.min(
        1,
        (dt - previous[index]) /
          Math.max(0.01, previous[index + 8] - previous[index]),
      ),
    )
    const a = index
    const lerp = (k) =>
      previous[a + k] + blend * (previous[a + k + 8] - previous[a + k])
    shape.position.set(lerp(1), lerp(2), lerp(3))
    shape.quaternion
      .fromArray(previous, a + 4)
      .normalize()
      .slerp(q.fromArray(previous, a + 12).normalize(), blend)
    const gap = shape.position.distanceToSquared(p)
    shape.visible = gap > 12 && gap < 180 * 180
  }
  function save() {
    if (size < 32) return
    const record = {
      body: g.settings.vehicle.body,
      path: Array.from(
        samples.subarray(0, size),
        (n) => Math.round(n * 1000) / 1000,
      ),
    }
    clear()
    install(record)
    inside = true
    try {
      localStorage.setItem(key + area, JSON.stringify(record))
    } catch {}
  }
  return {
    sample,
    save,
    hide() {
      if (shape) shape.visible = false
      start = -1
      inside = false
    },
    get path() {
      return enabled ? previous : null
    },
  }
}
