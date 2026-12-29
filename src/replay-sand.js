import {
  BufferGeometry,
  BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  Group,
  DoubleSide,
  DynamicDrawUsage,
  Vector3,
  DataTexture,
  LinearFilter,
  RepeatWrapping,
} from 'three/webgpu'
import { footing } from './footing.js'
import { sandClumps } from './roost.js'

const clamp = (v) => Math.min(1, Math.max(0, v))
const rand = (i) => (Math.imul(i ^ (i >>> 13), 134775813) >>> 0) / 4294967296
function quads(capacity, map) {
  const g = new BufferGeometry()
  const attr = (name, size) => {
    const a = new BufferAttribute(
      new Float32Array(capacity * 4 * size),
      size,
    ).setUsage(DynamicDrawUsage)
    g.setAttribute(name, a)
    return a
  }
  const p = attr('position', 3),
    c = attr('color', 4),
    st = attr('uv', 2)
  const indices = new Uint16Array(capacity * 6)
  for (let i = 0, k = 0; i < capacity; i++, k += 4) {
    indices.set([k, k + 1, k + 2, k + 2, k + 1, k + 3], 6 * i)
    st.setXY(k, 0, 0)
    st.setXY(k + 1, 1, 0)
    st.setXY(k + 2, 0, 1)
    st.setXY(k + 3, 1, 1)
  }
  g.setIndex(new BufferAttribute(indices, 1))
  const m = new MeshBasicMaterial({
    map,
    side: DoubleSide,
    transparent: true,
    depthWrite: false,
    vertexColors: true,
  })
  m.forceSinglePass = true
  const mesh = new Mesh(g, m)
  mesh.frustumCulled = false
  return {
    mesh,
    p,
    c,
    st,
    draw: (n, update = true) => {
      g.setDrawRange(0, Math.min(n, capacity) * 6)
      mesh.visible = n > 0
      if (update && n) c.needsUpdate = p.needsUpdate = true
    },
  }
}
function dustMap() {
  const map = sandClumps()
  const { data, width: n } = map.image
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const u = i / n - 0.5,
        v = j / n - 0.5
      const k = (j * n + i) * 4
      const mask = clamp((0.5 - Math.sqrt(u * u + v * v)) / 0.37)
      data[k + 3] = Math.floor(data[k + 3] * mask * mask * (3 - 2 * mask))
    }
  map.needsUpdate = true
  return map
}
function tread() {
  const n = 64,
    data = new Uint8Array(n * n * 4)
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const k = (j * n + i) * 4
      const x = i / n - 0.5,
        y = j / n
      const block = Math.sin(
        Math.PI * 2 * (y + 0.95 * Math.abs(x) + (x > 0 ? 0.38 : 0)),
      )
      const d = Math.abs(x) + 0.02 * (rand(97 + k) - 0.5)
      const rim = clamp(1 - Math.abs(d - 0.34) * 9)
      const core = clamp(1 - (d - 0.21) * 9)
      data[k] = 39 + 137 * rim
      data[k + 1] = 20 + 93 * rim
      data[k + 2] = 12 + 48 * rim
      data[k + 3] = Math.round(
        (core * (83 + 16 * block) + rim * 51) * (0.8 + 0.2 * rand(k * 1271)),
      )
    }
  const m = new DataTexture(data, n, n)
  m.minFilter = m.magFilter = LinearFilter
  m.wrapT = RepeatWrapping
  m.needsUpdate = true
  return m
}

// Rebuild just the visible history, in chronological order. Scrubbing cannot
// stamp future tyre tracks into the live sand or disturb existing ruts.
export function replaySand(g, history) {
  const group = new Group()
  group.name = 'Replay sand'
  group.visible = false
  const trails = quads(2048, tread()),
    clouds = quads(960, dustMap())
  group.add(trails.mesh, clouds.mesh)
  g.rig.scene.add(group)
  trails.mesh.renderOrder = 4
  clouds.mesh.renderOrder = 9
  const normal = new Vector3(),
    forward = new Vector3()
  const replay = {
    positions: new Float32Array(2880),
    alphas: new Float32Array(960),
    sizes: new Float32Array(960),
    activeLimit: 0,
  }
  const opacityByStrip = new Float32Array(2048)
  const byFrame = new Uint16Array(256)
  const source = new Float32Array(4 * 256)
  function build(bike) {
    const { p, c, st } = trails
    const turn = [0, 0, 0, 0]
    let q = 0
    const day = 0.065 + 0.935 * (1 - g.timeOfDay.state.night)
    for (let i = 0; i < history.count; i++) {
      const f = history.frame(i),
        before = history.frame(i - 1)
      forward.set(0, 0, 1).applyQuaternion(f.rotation)
      const dx = forward.x,
        dz = forward.z
      const length = Math.max(0.4, Math.hypot(dx, dz))
      for (let w = 0; w < 4; w += bike ? 2 : 1) {
        const a = f.wheels[w],
          b = before.wheels[w]
        if (a.contact)
          source[i * 4 + w] = footing(g, a.contactX, a.contactZ, normal)
        if (!i || !a.contact || !b.contact) continue
        const vx = a.contactX - b.contactX,
          vz = a.contactZ - b.contactZ
        const d = Math.hypot(vx, vz)
        if (d < 0.006 || d > 5) continue
        const slices = Math.min(4, Math.ceil(d / 0.65))
        for (let j = 0; j < slices && q < 2048; j++) {
          const wide =
            (bike ? 0.15 : 0.276) + 0.09 * Math.abs(f.telemetry.slipAngle)
          for (let l = 0; l < 4; l++) {
            const t = (j + (l >> 1)) / slices
            const s = (l % 2 ? 1 : -1) * wide
            const x = b.contactX + t * vx + (s * dz) / length,
              z = b.contactZ + t * vz - (s * dx) / length
            const y = footing(g, x, z, normal)
            p.setXYZ(q * 4 + l, x, y + 0.022, z)
            st.setXY(q * 4 + l, l % 2, (turn[w] + t * d) * 5.65)
            c.setXYZW(q * 4 + l, day, day, day, w < 2 ? 0.32 : 0.94)
          }
          opacityByStrip[q] = w < 2 ? 0.32 : 0.94
          q++
        }
        turn[w] += d
      }
      byFrame[i] = q
    }
    trails.st.needsUpdate = true
    trails.draw(q)
    group.visible = true
  }
  function render(time, camera, bike, tile) {
    const i = history.index(time)
    if (tile?.w) {
      // The distant ribbon fades in where the 3-D bed fades out. Use the
      // wheel position, not the quad centre, to keep the join continuous.
      const xy = trails.p.array,
        c = trails.c.array
      for (let j = 0; j < 4 * byFrame[i]; j++) {
        const edge = Math.max(
          Math.abs(xy[3 * j] - tile.x),
          Math.abs(xy[3 * j + 2] - tile.y),
        )
        const t = clamp((edge - 6.1) / 3.55)
        c[4 * j + 3] = opacityByStrip[j >> 2] * t * t * (3 - 2 * t)
      }
      trails.c.needsUpdate = true
    }
    trails.draw(byFrame[i], false)
    let count = 0
    const m = camera.matrixWorld.elements
    const day = 0.065 + 0.935 * (1 - g.timeOfDay.state.night)
    const rgb = g.airborneColor
    const key = g.sunDir
    const scattering = clamp(-(m[8] * key.x + m[9] * key.y + m[10] * key.z))
    const flare = day * (0.082 + 0.59 * scattering ** 4)
    const tail = (1 - day) * (1 - day)
    for (let j = i; j >= 0; j--) {
      const f = history.frame(j)
      const elapsed = time - f.time
      if (elapsed > 1.48) break
      const prev = history.frame(j - 1)
      const steer = f.telemetry.slipAngle
      const speed = f.telemetry.speedKph
      if (speed < 3) continue
      forward.set(0, 0, 1).applyQuaternion(f.rotation)
      const load = clamp(
        0.0056 * speed +
          0.96 * Math.abs(steer) +
          f.control.handbrake * 0.64 +
          f.telemetry.landingImpact * 0.44,
      )
      for (let w = 0; w < 4; w += bike ? 2 : 1) {
        const wheel = f.wheels[w]
        if (!wheel.contact) continue
        const side = bike ? (w === 0 ? 1 : -1) : Math.sign(wheel.x)
        const weight = clamp(
          0.44 + 0.24 * (wheel.press || 0) + 0.47 * (wheel.bank || 0),
        )
        const strength = load * weight * (bike ? 0.93 : w < 2 ? 0.58 : 1)
        const old = prev.wheels[w]
        const light = 0.19 + strength * 0.6
        const u = wheel.contactX,
          v = wheel.contactZ
        const floor = source[j * 4 + w]
        // Break up the row of equally spaced puffs by releasing each
        // parcel somewhere along the recorded wheel sweep. Interpolate
        // the source height as well, including on steep dune faces.
        const canBlend = j > 0 && old.contact && f.time - prev.time < 0.16
        const remaining = 1.48 - elapsed
        const jets = remaining < 0.5 ? 2 : 5
        for (let k = 0; k < jets && count < 960; k++) {
          const seed = j * 1931 + w * 37 + k * 787 + 31
          const s = rand(seed * 21371),
            r = rand(seed * 172339)
          const high = k < 2
          const e = canBlend ? (((2 * k) % 5) + rand(seed * 82139)) * 0.2 : 0
          const age = elapsed + e * (f.time - prev.time)
          const offsetX = (old.contactX - u) * e,
            offsetZ = (old.contactZ - v) * e
          const life = high ? 1.16 + 0.28 * r : 0.31 + 0.53 * s
          const t = age / life
          if (t >= 1) continue
          const d = (1 - Math.exp(-1.7 * age)) * 0.58
          const lateral =
            (side * (0.58 + strength * 5.6) * r - steer * strength * 7) * d
          const along = d * (1.22 + 6.5 * s * strength)
          const dx = forward.z * lateral - forward.x * along
          const dz = -forward.x * lateral - forward.z * along
          const rise = high
            ? (1.8 + 0.7 * s) * d * light
            : age * (1.44 + strength * (3.1 + r * 2.4)) - 4.9 * age * age
          if (rise < -0.08) continue
          const x = u + dx + offsetX,
            z = v + dz + offsetZ
          const y =
            floor +
            (source[(j - 1) * 4 + w] - floor || 0) * e +
            0.064 +
            rise -
            (wheel.normalX * dx + wheel.normalZ * dz) /
              Math.max(0.36, wheel.normalY)
          const radius =
            (high ? 0.41 + (0.88 + r * 0.28) * t : 0.142 + 0.45 * t) *
            (0.58 + 0.64 * load)
          const opacity =
            (high ? 0.143 : 0.4) * strength * (1 - t * t) * clamp(age * 27)
          replay.positions[count * 3] = x
          replay.positions[count * 3 + 1] = y
          replay.positions[count * 3 + 2] = z
          replay.sizes[count] = radius * 2
          replay.alphas[count] = opacity
          const shade = day * (0.49 + 0.28 * r + 0.27 * t)
          const glow = flare * (0.44 + 0.56 * s)
          const lamp =
            w >= 2
              ? tail * clamp(1 - age * 2.8) * (0.128 + 0.42 * f.control.brake)
              : 0
          const turn = rand(seed * 23873) * 6.283 + age * (r - 0.5) * 2.1
          const cs = Math.cos(turn),
            sn = Math.sin(turn)
          for (let l = 0; l < 4; l++) {
            const right = radius * (l % 2 ? 1 : -1),
              up = radius * (l < 2 ? -1 : 1)
            const a = right * cs + up * sn,
              b = (up * cs - right * sn) * (high ? 0.88 : 0.71)
            const id = count * 4 + l
            clouds.p.setXYZ(
              id,
              x + a * m[0] + b * m[4],
              y + a * m[1] + b * m[5],
              z + a * m[2] + b * m[6],
            )
            clouds.c.setXYZW(
              id,
              shade * rgb.r + glow + lamp,
              shade * rgb.g + glow * 0.52,
              shade * rgb.b + glow * 0.175,
              opacity,
            )
          }
          count++
        }
      }
    }
    replay.activeLimit = count
    if (g.wakeLight?.plume) g.wakeLight.plume.replay = replay
    clouds.draw(count)
  }
  return {
    build,
    render,
    hide() {
      replay.activeLimit = 0
      group.visible = false
    },
  }
}
