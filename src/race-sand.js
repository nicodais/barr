import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  DoubleSide,
  DynamicDrawUsage,
  Mesh,
  MeshBasicMaterial,
  Vector3,
  Color,
} from 'three/webgpu'
import { carSample } from './medal-lines.js'
import { groundAt } from './spindrift.js'
import { rivalLamps } from './rival-light.js'
import { rivalShade } from './rival-shade.js'
import { footing } from './footing.js'

const saturate = (x) => Math.max(0, Math.min(1, x))
const hash = (i) =>
  ((Math.imul(1597334677, i | 0) ^ Math.imul(83173, i * 43)) >>> 0) / 4294967296
function atlas() {
  const canvas = document.createElement('canvas')
  canvas.width = 384
  canvas.height = 128
  const c = canvas.getContext('2d')
  const data = c.createImageData(384, 128)
  for (let y = 0; y < 128; y++)
    for (let x = 0; x < 384; x++) {
      const i = 384 * y + x
      const u = ((x % 128) - 63.5) / 64,
        v = (y - 63.5) / 64
      const r = Math.sqrt(u * u + v * v)
      let a
      if (x < 128) {
        const k =
          0.85 + 0.15 * Math.sin(7 * v + 9 * u) * Math.cos(13 * u - 4 * v)
        const d = (1 - r) * k
        a =
          saturate(d * d * 3.41) * saturate(0.96 - r) * (0.69 + 0.48 * hash(i))
      } else if (x < 256) {
        a =
          saturate(1 - 0.74 * u * u - 0.73 * v * v) ** 1.38 *
          saturate((1 - Math.max(Math.abs(u), Math.abs(v))) * 3.1)
      } else {
        a =
          saturate(3.9 * (1 - Math.abs(u))) *
          (0.75 +
            0.14 * Math.cos(u * 10) +
            0.07 * Math.cos(6.28 * v * 4 + 0.7 * Math.abs(u)))
      }
      data.data[4 * i] = data.data[4 * i + 1] = data.data[4 * i + 2] = 255
      data.data[4 * i + 3] = Math.round(saturate(a) * 255)
    }
  c.putImageData(data, 0, 0)
  return new CanvasTexture(canvas)
}

// A single small stream for the three cars. Reconstruct the wake at the
// requested clock, including when scrubbing backwards. No dead particles
// to age and no extra stamps on the player's physical sand bed.
export function raceSand(g, root) {
  const geo = new BufferGeometry(),
    limit = 4400
  function stream(key, n) {
    const a = new BufferAttribute(new Float32Array(n * limit), n).setUsage(
      DynamicDrawUsage,
    )
    geo.setAttribute(key, a)
    return a
  }
  const pos = stream('position', 3),
    color = stream('color', 4),
    uv = stream('uv', 2)
  const ix = new BufferAttribute(new Uint16Array(limit * 6), 1).setUsage(
    DynamicDrawUsage,
  )
  geo.setIndex(ix)
  const mat = new MeshBasicMaterial({
    map: atlas(),
    transparent: true,
    vertexColors: true,
    depthWrite: false,
    side: DoubleSide,
    fog: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  })
  mat.forceSinglePass = true
  const mesh = new Mesh(geo, mat)
  mesh.name = 'Rival shadows, tracks and spray'
  mesh.frustumCulled = false
  mesh.renderOrder = 4
  root.add(mesh)
  // Trailing particles on the left and right of a car refer to the same
  // past poses on successive frames. The longest wake spans 32 samples.
  const wakes = Array.from({ length: 3 }, () => ({
    ring: Array.from({ length: 32 }, carSample),
    line: null,
    rate: 0,
  }))
  const p = new Vector3(),
    side = new Vector3(),
    fwd = new Vector3(),
    normal = new Vector3()
  const right = new Vector3(),
    up = new Vector3(),
    ray = new Vector3()
  const tint = new Color(),
    sand = new Color(),
    brown = new Color(0.044, 0.016, 0.009)
  let count = 0,
    written = 0
  function point(x, y, z, u, v, c, a) {
    pos.setXYZ(count, x, y, z)
    uv.setXY(count, u, v)
    color.setXYZW(count, c.r, c.g, c.b, a)
    count++
  }
  function join(k, t) {
    const a = ix.array
    a[written++] = k
    a[written++] = k + 1
    a[written++] = t
    a[written++] = k + 1
    a[written++] = t + 1
    a[written++] = t
  }
  const height = (x, z) => {
    const n = groundAt(g.terrain.surface, x, z)
    return n > -900 ? n : footing(g, x, z, normal)
  }
  const cast = rivalShade(g, height, point, join)
  const lamps = rivalLamps(g, height, point, join)
  function begin() {
    count = written = 0
    const camera = g.chase.camera
    camera.updateMatrixWorld()
    right.setFromMatrixColumn(camera.matrixWorld, 0)
    up.setFromMatrixColumn(camera.matrixWorld, 1)
    sand.copy(g.dust.material.uniforms.uColor.value).multiplyScalar(0.84)
  }

  // Use the measured spring positions. Only compensate the visual
  // mismatch between the recorded centre and the current contact mesh
  // while that wheel was in contact. Never tether an airborne wheel.
  const tireShade = new Color(0.012, 0.006, 0.004)
  function contacts(pose, fade, index, dist) {
    if (dist > 48 || !pose.contact) return
    const radius = index === 2 ? 0.82 : 0.8
    const axle = index === 2 ? 1.15 : 1.45
    side.set(1, 0, 0).applyQuaternion(pose.rotation)
    fwd.set(0, 0, 1).applyQuaternion(pose.rotation)
    const visible = fade * saturate((48 - dist) / 19)
    for (let i = 0; i < 4; i++) {
      if (!(pose.contact & (1 << i))) continue
      p.set(i % 2 ? radius : -radius, pose.heights[i], i < 2 ? axle : -axle)
        .applyQuaternion(pose.rotation)
        .add(pose.position)
      const h = height(p.x, p.z)
      const gap = p.y - 0.425 - h
      // Settle at most six centimetres. Smoothly withdraw the contact
      // if the tyre has been lifted between two recorded samples.
      const burial = 0.024
      pose.heights[i] -= Math.max(-0.035, Math.min(0.062, gap + burial))
      const alpha = visible * 0.84 * saturate((0.21 - gap) * 6)
      if (alpha < 0.01) continue
      for (let j = 0; j <= 2; j++)
        for (let k = 0; k <= 2; k++) {
          const x = p.x + side.x * (k - 1) * 0.34 + fwd.x * (j - 1) * 0.52
          const z = p.z + side.z * (k - 1) * 0.34 + fwd.z * (j - 1) * 0.52
          if (j && k < 2) join(count - 3, count)
          point(
            x,
            height(x, z) + 0.039,
            z,
            0.344 + 0.156 * k,
            0.028 + 0.47 * j,
            tireShade,
            alpha,
          )
        }
    }
  }

  function shadow(pose, fade, buggy) {
    const origin = pose.position
    const bed = height(origin.x, origin.z)
    const sun = g.sunDir
    const clearance = Math.max(0, origin.y - bed - 1.07)
    const base = fade * (0.66 - 0.49 * saturate(clearance / 3))
    const offset = 0.56 * saturate(sun.y * 9)
    side
      .set(1, 0, 0)
      .applyQuaternion(pose.rotation)
      .multiplyScalar(buggy ? 1.13 : 1.37)
    fwd
      .set(0, 0, 1)
      .applyQuaternion(pose.rotation)
      .multiplyScalar(buggy ? 1.98 : 2.87)
    const ox = origin.x - sun.x * offset,
      oz = origin.z - sun.z * offset
    for (let j = 0; j <= 6; j++)
      for (let i = 0; i <= 4; i++) {
        const u = i / 4,
          v = j / 6
        const x = ox + side.x * (u * 2 - 1) + fwd.x * (v * 2 - 1)
        const z = oz + side.z * (u * 2 - 1) + fwd.z * (v * 2 - 1)
        const h = height(x, z)
        if (i < 4 && j > 0) join(count - 5, count)
        point(
          x,
          h + 0.028,
          z,
          (1.025 + u * 0.95) / 3,
          0.02 + v * 0.96,
          brown,
          base,
        )
      }
  }

  function dust(x, y, z, radius, age, amount) {
    const camera = g.chase.camera
    ray.set(x - camera.position.x, y - camera.position.y, z - camera.position.z)
    const distance = ray.length()
    const near = saturate((distance - 3.8) * 0.25)
    if (near <= 0 || amount <= 0.008) return
    const sun = g.sunDir
    const key = ray.dot(sun) / distance
    const back =
      Math.max(0, key) ** 7 *
      saturate(9 * sun.y) *
      (1 - (g.timeOfDay?.state.night || 0))
    const visible = g.wakeLight.terrain(x, y, z, radius)
    tint
      .copy(sand)
      .multiplyScalar((0.44 + 0.51 * visible) * (0.68 + 0.33 * age))
    tint.r += back * visible * 0.49
    tint.g += back * visible * 0.236
    tint.b += back * visible * 0.104
    const alpha = amount * near
    const k = count
    for (let i = 0; i < 4; i++) {
      const u = i & 1,
        v = i >> 1
      const a = (2 * u - 1) * radius,
        b = (2 * v - 1) * radius * 0.8
      point(
        x + right.x * a + up.x * b,
        y + right.y * a + up.y * b,
        z + right.z * a + up.z * b,
        0.007 + 0.32 * u,
        0.02 + 0.96 * v,
        tint,
        alpha,
      )
    }
    join(k, k + 2)
  }

  function build(line, clock, pose, fade, index, dist) {
    cast(pose, fade, index, dist, count)
    shadow(pose, fade, index === 2)
    contacts(pose, fade, index, dist)
    lamps(pose, fade, index, dist, count)
    if (clock <= 0.02 || dist > 87) return
    const rate = dist > 42 ? 12 : 19
    const life = 1.6
    const steps = Math.ceil(rate * life)
    const frame = Math.floor(clock * rate)
    const memory = wakes[index]
    if (line !== memory.line || memory.rate !== rate) {
      memory.line = line
      memory.rate = rate
      for (const old of memory.ring) old.tick = -1
    }
    const spread = index === 2 ? 0.82 : 0.8
    const tail = index === 2 ? -1.15 : -1.45
    for (let w = 2; w <= 3; w++) {
      let previous = -1
      const dir = w === 2 ? -1 : 1
      for (let j = steps; j >= 0; j--) {
        const tick = frame - j
        if (tick < 0) continue
        const birth = tick / rate
        const q = memory.ring[tick & 31]
        if (q.tick !== tick) {
          line.sample(birth, q)
          q.tick = tick
        }
        if (!(q.contact & (1 << w)) || q.speed < 1.4) {
          previous = -1
          continue
        }
        p.set(dir * spread, q.heights[w] - 0.403, tail)
          .applyQuaternion(q.rotation)
          .add(q.position)
        side.set(1, 0, 0).applyQuaternion(q.rotation)
        const age = (clock - birth) / life
        const remaining = saturate(1 - age)
        const power = saturate(q.speed * 0.031 + Math.abs(q.slip) * 0.69)
        // The wake is visual only. Seat it on the visible triangles rather
        // than cutting a second set of physics grooves across the player.
        if (dist < 53) {
          const start = count
          for (let m = 0; m < 2; m++) {
            const extent = (m - 0.5) * 0.412
            const x = p.x + side.x * extent,
              z = p.z + side.z * extent
            const y = height(x, z)
            point(
              x,
              y + 0.023,
              z,
              0.675 + 0.315 * m,
              0.01 + 0.98 * (tick & 1),
              brown,
              0.38 * fade * remaining,
            )
          }
          if (previous !== -1) join(previous, start)
          previous = start
        }
        const seed = tick * 31 + index * 3271 + w * 161
        const fraction = hash(seed)
        const kick =
          dir * (0.05 + age * (1.43 + 1.21 * power)) * (0.47 + fraction) +
          q.slip * age * 4.2
        const x = p.x + side.x * kick,
          z = p.z + side.z * kick
        const rise = 0.18 + age * (0.67 + power * (0.4 + 1.62 * hash(seed + 2)))
        const r =
          (0.47 + 0.78 * fraction) * (1 + 2.21 * age) * (0.79 + 0.4 * power)
        const strength =
          (0.165 + 0.32 * power) * fade * remaining ** 1.6 * saturate(10 * age)
        dust(x, p.y + rise, z, r, age, strength)
      }
    }
  }
  function finish() {
    mesh.visible = written > 0
    geo.setDrawRange(0, written)
    if (!written) return
    if (count > limit || written > ix.count)
      throw Error('Race spray exceeded capacity')
    for (const a of [pos, color, uv, ix]) {
      a.clearUpdateRanges()
      a.addUpdateRange(0, a === ix ? written : a.itemSize * count)
      a.needsUpdate = true
    }
  }
  return { begin, build, finish }
}
