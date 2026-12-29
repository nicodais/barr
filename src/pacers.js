import {
  BufferGeometry,
  BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  Vector3,
  Quaternion,
} from 'three/webgpu'

const kinds = ['wagon', 'pickup', 'buggy', 'moto']
const stride = 8,
  limit = 300,
  hz = 60
const key = (id) => 'shamal.pacer.v1.' + id
const memory = new Map()
const clamp = (x) => Math.max(0, Math.min(1, x))
const read = (data, n, p, q) => {
  p.fromArray(data, n + 1).multiplyScalar(1 / 16)
  q.fromArray(data, n + 4).normalize()
}

// Clock plus seven transform components. A minute uses about ten KB.
// Wall clock pauses have no effect and a +2s recovery leaves a gap.
export class Trace {
  data = new Int16Array((10 * limit + 4) * stride)
  constructor(body) {
    this.body = body
  }
  count = 0
  invalid = false
  sample(time, p, q, finish = false) {
    if (
      time > limit ||
      this.count >= this.data.length ||
      Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) >= 2047
    )
      this.invalid = true
    if (this.invalid) return
    const i = this.count,
      d = this.data,
      tick = Math.round(time * hz)
    if (i && tick <= d[i - stride]) return
    if (!finish && i && tick - d[i - stride] < 6) return
    d[i] = tick
    d[i + 1] = Math.round(p.x * 16)
    d[i + 2] = Math.round(p.y * 16)
    d[i + 3] = Math.round(p.z * 16)
    d[i + 4] = Math.round(q.x * 32767)
    d[i + 5] = Math.round(q.y * 32767)
    d[i + 6] = Math.round(q.z * 32767)
    d[i + 7] = Math.round(q.w * 32767)
    this.count += stride
  }
  save(id, time, storage) {
    if (this.invalid || this.count < 16 || !kinds.includes(this.body)) return
    const bytes = new Uint8Array(this.data.buffer, 0, this.count * 2)
    let packed = ''
    for (let j = 0; j < bytes.length; j += 4096)
      packed += String.fromCharCode(...bytes.subarray(j, j + 4096))
    const run = { time, body: this.body, samples: btoa(packed) }
    memory.set(id, run)
    try {
      ;(storage ?? localStorage).setItem(key(id), JSON.stringify(run))
    } catch {}
  }
}
export function readTrace(id, time, storage) {
  if (!Number.isFinite(time) || time > limit) return null
  try {
    const run =
      memory.get(id) || JSON.parse((storage ?? localStorage).getItem(key(id)))
    if (
      !run ||
      time !== run.time ||
      !kinds.includes(run.body) ||
      typeof run.samples !== 'string' ||
      run.samples.length > 66000
    )
      return null
    const text = atob(run.samples)
    if (text.length < 32 || text.length % (stride * 2) !== 0) return null
    const bytes = Uint8Array.from(text, (c) => c.charCodeAt(0))
    const d = new Int16Array(bytes.buffer)
    if (d[d.length - stride] !== Math.round(time * hz)) return null
    for (let i = 0; i < d.length; i += stride) {
      if (d[i] < 0 || (i && d[i] <= d[i - stride])) return null
      if (
        Math.abs(Math.hypot(d[i + 4], d[i + 5], d[i + 6], d[i + 7]) - 32767) >
        42
      )
        return null
    }
    return { body: run.body, data: d }
  } catch {
    return null
  }
}
export function motion(data) {
  const p = new Vector3(),
    q = new Quaternion()
  return (time, obj) => {
    const t = time * hz
    if (t < data[0] || t > data[data.length - stride]) return false
    let a = 0,
      b = data.length / stride - 1
    while (b - a > 1) {
      const c = (a + b) >> 1
      if (t >= data[c * stride]) a = c
      else b = c
    }
    const from = a * stride,
      to = b * stride
    const gap = data[to] - data[from]
    if (gap > 18) return false
    read(data, from, obj.position, obj.quaternion)
    read(data, to, p, q)
    if (p.distanceToSquared(obj.position) > 240) return false
    const f = (t - data[from]) / gap
    obj.position.lerp(p, f)
    obj.quaternion.slerp(q, f)
    return true
  }
}

export function pacerGeometry(raw, body) {
  const d = new DataView(raw)
  let start = 0
  for (const id of kinds) {
    const n = d.getUint16(start, true),
      count = d.getUint16(start + 2, true)
    start += 4
    if (n > 7000 || count > 10000 || !n || !count)
      throw Error('Unexpected pacer size')
    if (id !== body) {
      start += n * 8 + count * 6
      continue
    }
    const geo = new BufferGeometry()
    const p = new Float32Array(n * 3)
    const c = new Float32Array(n * 3)
    for (let i = 0; i < n; i++, start += 8) {
      for (let j = 0; j < 3; j++)
        p[3 * i + j] = d.getInt16(start + 2 * j, true) / 4096
      const v = d.getUint16(start + 6, true) / 65535
      c[i * 3] = v * 0.18
      c[i * 3 + 1] = v * 1.7
      c[i * 3 + 2] = v * 2.52
    }
    geo.setAttribute('position', new BufferAttribute(p, 3))
    geo.setAttribute('color', new BufferAttribute(c, 3))
    geo.setIndex(new BufferAttribute(new Uint16Array(raw, start, count * 3), 1))
    geo.computeBoundingSphere()
    return geo
  }
}
let kit
function load() {
  return (kit ??= fetch(window.shamalAsset('/field/pacers.mesh'))
    .then((r) => {
      if (!r.ok) throw Error('Pacer pack unavailable')
      return r.arrayBuffer()
    })
    .catch((e) => {
      kit = null
      throw e
    }))
}

// One unlit draw for the previous best. No new physics body, lights,
// shadows, marks, particle emitters or near-camera shell around the driver.
export function pacer(g) {
  let node,
    body,
    trace,
    locate,
    past,
    epoch = 0
  function hide() {
    if (node) node.visible = false
  }
  function prepare(run) {
    const token = ++epoch
    hide()
    locate = past = trace = null
    if (!run) return
    trace = new Trace(g.settings.vehicle.body)
    past = readTrace(run.course.id, run.previous?.time)
    if (!past) return
    locate = motion(past.data)
    if (body === past.body && node) return
    load()
      .then((raw) => {
        if (epoch !== token) return
        const geometry = pacerGeometry(raw, past.body)
        if (!geometry) return
        if (node) {
          node.geometry.dispose()
          node.geometry = geometry
        } else {
          const mat = new MeshBasicMaterial({
            vertexColors: true,
            transparent: true,
            depthWrite: false,
            opacity: 0.42,
          })
          node = new Mesh(geometry, mat)
          node.name = 'Sprint personal best'
          node.visible = false
          g.rig.scene.add(node)
        }
        body = past.body
      })
      .catch(() => {
        if (epoch === token) {
          locate = null
          past = null
        }
      })
  }
  function collect(run) {
    if (!trace || !run.started) return
    if (trace.body !== g.settings.vehicle.body) trace.invalid = true
    trace.sample(run.clock, g.curPos, g.curQuat, run.done)
    if (run.done && run.record) trace.save(run.course.id, run.clock)
  }
  function draw(run) {
    hide()
    if (
      !node ||
      !locate ||
      past.body !== body ||
      !run?.started ||
      run.done ||
      g.choosing ||
      g.photo.active ||
      !window.Desert.ghosts()
    )
      return
    if (!locate(run.clock, node)) return
    const dist = node.position.distanceTo(g.renderPos)
    const near = node.position.distanceTo(g.chase.camera.position)
    const a =
      clamp((dist - 2.8) / 4) *
      clamp((near - 3.55) / 3) *
      clamp((145 - dist) / 55)
    node.material.opacity = 0.56 * a
    node.visible = a > 0.038
  }
  return {
    collect,
    prepare,
    draw,
    hide,
    get available() {
      return !!past
    },
    get node() {
      return node
    },
  }
}

export function timeLoss(run) {
  if (!run.previous) return null
  let lastDelta = 0,
    worst = 0.071,
    gate = 0
  run.splits.forEach((t, i) => {
    const d = t - run.previous.splits[i]
    if (d - lastDelta > worst) {
      worst = d - lastDelta
      gate = i + 1
    }
    lastDelta = d
  })
  return gate ? { gap: worst, gate } : null
}
