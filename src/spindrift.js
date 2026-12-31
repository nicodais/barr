import { softenSheet } from './curtain.js'
import {
  BufferGeometry,
  BufferAttribute,
  DynamicDrawUsage,
  DataTexture,
  MeshBasicMaterial,
  MeshBasicNodeMaterial,
  Mesh,
  DoubleSide,
  LinearFilter,
  LinearMipmapLinearFilter,
} from 'three/webgpu'

// An alpha mask for sheets of airborne grains. The narrow crosswind bands
// break apart at different speeds. Generate it once, even for the offline game.
function grains() {
  const w = 256,
    h = 128,
    a = new Uint8Array(w * h * 4)
  let seed = 6044
  const roll = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const bands = Array.from({ length: 38 }, () => [
    roll(),
    roll(),
    0.06 + roll() * 0.24,
    0.006 + roll() ** 2 * 0.12,
    roll() * 0.6 + 0.24,
  ])
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4,
        u = x / (w - 1),
        v = y / (h - 1),
        c =
          v +
          0.041 * Math.sin(8 * u + v * 6) +
          0.017 * Math.sin(24 * u + v * 13)
      let cloud = 0.23
      for (const [a, b, r, s, weight] of bands)
        cloud += weight * Math.exp(-(((u - a) / r) ** 2 + ((c - b) / s) ** 2))
      a[i] = a[i + 1] = a[i + 2] = 255
      const edge = Math.sin(Math.PI * u) * Math.sin(Math.PI * v)
      a[i + 3] = Math.min(
        255,
        255 * cloud * edge * edge * (0.54 + 0.6 * roll()),
      )
    }
  const map = new DataTexture(a, w, h)
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

const sat = (x) => Math.min(1, Math.max(0, x))
// Linear interpolation on the actual terrain triangles. The grid and contact
// texture have opposite storage order, so index the two independently.
// The render patch spends extra vertices near the tyres. Its 193
// positions per axis are *not* a 25 cm grid. The 25 x 25 source samples
// still have the exact same triangulation as the underlying terrain.
// Look up those heights directly and interpolate the separate, regular
// displacement map. This keeps ballistic parcels on the correct hillside.
export function undisturbed(bed, x, z) {
  const grid = bed.uniforms.uContactSize.value,
    half = (grid - 1) * 0.5
  const u = (x - bed.cx) * 4 + half,
    v = (z - bed.cz) * 4 + half
  if (!(u >= 0 && v >= 0 && u < grid - 1 && v < grid - 1)) return -1000
  const map = bed.patchY
  const a = map ? u * 0.125 : u,
    b = map ? v * 0.125 : v
  const i = Math.floor(a),
    j = Math.floor(b),
    s = a - i,
    t = b - j
  const points = map || bed.mesh.geometry.attributes.position.array
  const stride = map ? 25 : grid,
    step = map ? 1 : 3
  const k = (i * stride + j) * step + (map ? 0 : 1)
  return (
    points[k] * (1 - Math.max(s, t)) +
    points[k + (s > t ? stride : 1) * step] * Math.abs(s - t) +
    points[k + (stride + 1) * step] * Math.min(s, t)
  )
}
export function groundAt(bed, x, z, nearWheel = false) {
  const h = undisturbed(bed, x, z)
  if (h < -900) return h
  const grid = bed.uniforms.uContactSize.value,
    half = (grid - 1) * 0.5,
    u = (x - bed.cx) * 4 + half,
    v = (z - bed.cz) * 4 + half
  const px = Math.floor(u),
    pz = Math.floor(v),
    rx = u - px,
    rz = v - pz
  const img = bed.pixels,
    lo = (pz * grid + px) * 4,
    hi = lo + grid * 4
  const near = img[lo] + (img[lo + 4] - img[lo]) * rx,
    far = img[hi] + (img[hi + 4] - img[hi]) * rx
  const height = (near + (far - near) * rz - 128) * (0.12 / 127)
  return (
    h + (nearWheel && bed.tread ? bed.tread.heightAt(x, z, height) : height)
  )
}

export function spindrift(g, gpu = false) {
  const bed = g.terrain.surface
  const airSlots = 6,
    budget = airSlots + 36,
    rows = 7,
    cols = 3,
    flows = 36,
    n = (budget + flows) * rows * cols
  const geo = new BufferGeometry()
  const pos = new BufferAttribute(new Float32Array(3 * n), 3).setUsage(
    DynamicDrawUsage,
  )
  const rgba = new BufferAttribute(new Float32Array(4 * n), 4).setUsage(
    DynamicDrawUsage,
  )
  const uv = new BufferAttribute(new Float32Array(2 * n), 2),
    tri = []
  const normal = new BufferAttribute(new Float32Array(3 * n), 3)
  for (let k = 0; k < budget + flows; k++)
    for (let i = 0; i < rows; i++)
      for (let j = 0; j < cols; j++) {
        const a = (k * rows + i) * cols + j
        normal.setXYZ(a, 0, 1, 0)
        uv.setXY(a, i / (rows - 1), j / (cols - 1))
        if (i && j) tri.push(a - cols - 1, a - cols, a, a, a - 1, a - cols - 1)
      }
  geo.setIndex(tri)
  geo.setAttribute('position', pos)
  geo.setAttribute('normal', normal)
  geo.setAttribute('color', rgba)
  geo.setAttribute('uv', uv)
  const material = new (gpu ? MeshBasicNodeMaterial : MeshBasicMaterial)({
    map: grains(),
    transparent: true,
    depthWrite: false,
    vertexColors: true,
    side: DoubleSide,
  })
  softenSheet(material, gpu, true)
  material.forceSinglePass = true
  const mesh = new Mesh(geo, material)
  mesh.name = 'Wind and tyre transport'
  mesh.frustumCulled = false
  mesh.renderOrder = 2
  g.rig.scene.add(mesh)
  let seed = 327
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const pool = Array.from({ length: budget }, () => ({ life: 0, age: 0 }))
  const wind = g.terrain.sand.uWind.value
  let cursor = airSlots,
    lull = 19,
    carry = 0,
    prevX = Infinity,
    prevZ = Infinity,
    lastBody
  // A gust crosses a single exposed lip. Find a convex cross-section in
  // the wind direction, not the flat basin or the protected side of a dune.
  const burst = (eye, storm, fx, fz) => {
    let high = 0.095,
      source = null
    for (let i = 0; i < 14; i++) {
      const a = 6.283 * rand(),
        r = 10 + rand() * 4
      const x = eye.x + r * Math.sin(a),
        z = eye.z + r * Math.cos(a)
      const h = groundAt(bed, x, z)
      const up = groundAt(bed, x - 4 * wind.x, z - 4 * wind.y)
      const down = groundAt(bed, x + 4 * wind.x, z + 4 * wind.y)
      if (Math.min(h, up, down) < -980 || h < up - 0.35 || h < down - 0.8)
        continue
      if (Math.abs((x - eye.x) * fz - (z - eye.z) * fx) < 4 && !storm) continue
      const relief = h - (up + down) * 0.5
      if (relief > high) {
        high = relief
        source = { x, z }
      }
    }
    if (!source) return
    const count = storm > 0 ? airSlots : 2
    for (let i = 0; i < count; i++) {
      const p = pool[i]
      const side = (i - (count - 1) * 0.5) * 0.62
      p.x = source.x + side * wind.y - wind.x * (1 + rand() * 1.2)
      p.z = source.z - side * wind.x - wind.y * (1 + rand() * 1.2)
      p.age = 0
      p.life = 1.7 + rand() * 0.85 + storm * 0.55
      p.phase = rand() * 6.28
      p.length = (g.settings?.region === 'liwa' ? 3.65 : 2.8) + rand() * 2.3
      p.width = 0.54 + rand() * 0.57
      p.lift = 0.052 + rand() * 0.085 + storm * 0.08
      p.speed = 1.45 + rand() * 0.7
    }
  }
  return (dt, input, impact) => {
    const storm = sat(((g.weather.intensity || 0) - 0.12) / 0.72)
    const reduced = g.chase.reducedMotion
    g.terrain.sand.uStormLift.value = storm * storm * (reduced ? 0.13 : 0.55)
    if (!bed.mesh.visible || g.choosing) {
      mesh.visible = false
      return
    }
    const eye = g.renderPos,
      tele = g.vehicle.telemetry
    const speed = tele.speed,
      slip = sat(
        Math.abs(tele.slipAngle) * 2.4 +
          Math.max(input.brake, input.handbrake) * sat(speed / 9),
      )
    const gas = Math.max(0, input.throttle)
    const force = sat(
      speed / 22 + slip * 0.65 + gas * (1 - sat(speed / 8)) * 0.75 + impact,
    )
    const reset =
      Math.hypot(eye.x - prevX, eye.z - prevZ) > 10 || g.view !== lastBody
    if (reset) {
      for (const p of pool) p.life = 0
      carry = 0
      lull = 16 + rand() * 13
    }
    const fx = g.terrain.sand.uHeading.value.x,
      fz = g.terrain.sand.uHeading.value.y
    lull -= dt
    if (storm > 0.08) lull = Math.min(lull, 3.4)
    if (lull <= 0) {
      if (!reduced && (!g.lap || storm > 0.08))
        burst(eye, storm > 0.08 ? storm : 0, fx, fz)
      lull = storm > 0.08 ? 3.4 + rand() * 2 : 24 + rand() * 19
    }
    // Lift small fans aligned with the direction of travel. Turn the spray
    // across the slope when the car is sliding. Stop emitting in midair.
    if (force > 0.055 && tele.wheelsOnGround) {
      carry += Math.min(dt, 0.1) * (8 + force * 15) + impact * 4
      while (carry >= 1) {
        carry--
        const bike = g.settings.vehicle.body === 'moto'
        for (let h = 0; h < (bike ? 2 : 4); h++) {
          const front = bike ? h === 0 : h < 2
          const c = g.visualContacts[bike ? h * 2 : h]
          if (!c.contact) continue
          const p = pool[cursor]
          cursor = cursor + 1 === budget ? airSlots : cursor + 1
          const tyre = g.vehicle.soil?.wheels[bike ? h * 2 : h]
          const flow = tyre?.flow ?? slip
          const outflow = tyre?.shear ?? -Math.sign(tele.slipAngle)
          const side =
            (bike ? (h ? -1 : 1) : Math.sign(c.x)) * (1 - 0.59 * flow) +
            outflow * flow
          const out = side * (0.38 + rand() * 0.56),
            back = tele.forwardSpeed < -0.2 ? 1 : -1
          const norm = 1 / Math.hypot(out, back)
          p.dx = (back * fx + out * fz) * norm
          p.dz = (back * fz - out * fx) * norm
          p.x = c.contactX + fz * side * 0.21
          p.z = c.contactZ - fx * side * 0.21
          p.life = front
            ? 0.31 + 0.2 * rand()
            : Math.min(
                1.44,
                0.55 + rand() * 0.4 + slip * 0.44 + 0.25 * flow * slip,
              )
          p.age = 0
          p.phase = rand() * 6.28
          p.length = (1.2 + 1.35 * force) * (0.85 + 0.37 * rand())
          p.width = (0.44 + force * 0.54) * (bike ? 0.62 : front ? 0.64 : 1)
          p.lift =
            (0.115 + 0.235 * force + 0.34 * flow + 0.39 * impact) *
            (0.76 + 0.44 * rand())
          if (front) {
            p.lift *= 0.68
            p.length *= 0.53
          }
          p.speed = (front ? 0.72 : 1) * (2.35 + 3.45 * force + rand() * 0.98)
          p.alpha =
            (0.182 + 0.21 * force + 0.23 * flow + 0.082 * slip * flow) *
            (0.73 + 0.27 * c.softness) *
            (front ? 0.63 : 1)
        }
      }
    }
    prevX = eye.x
    prevZ = eye.z
    lastBody = g.view
    const light =
      (0.12 + 0.88 * sat((g.sunDir.y + 0.11) * 3.55)) *
      (1 - 0.71 * (g.timeOfDay?.state?.night || 0))
    let drawn = 0
    for (let k = 0; k < budget; k++) {
      const p = pool[k],
        air = k < airSlots
      if (air && reduced) {
        p.life = 0
        continue
      }
      if (
        p.age >= p.life ||
        Math.abs(p.x - eye.x) > 19 ||
        Math.abs(p.z - eye.z) > 19
      ) {
        p.life = 0
        continue
      }
      p.age += dt
      const f = sat(p.age / p.life),
        t = bed.time,
        angle = p.phase + t * 0.85
      const dx = air ? wind.x : p.dx,
        dz = air ? wind.y : p.dz
      const advection =
        p.speed *
        (air ? 1 + 0.21 * Math.sin(angle) + 0.58 * storm : 1 - f * 0.95)
      p.x +=
        (dx * advection + (air ? 0 : wind.x * f * (0.28 + 1.72 * storm))) * dt
      p.z +=
        (dz * advection + (air ? 0 : wind.y * f * (0.28 + 1.72 * storm))) * dt
      const phase = air
        ? Math.sin(f * Math.PI)
        : Math.sin(Math.PI * Math.sqrt(f))
      const opacity =
        light *
        phase *
        (air
          ? (0.095 + storm * 0.095) *
            sat((Math.hypot(p.x - eye.x, p.z - eye.z) - 5) / 4)
          : p.alpha)
      const L = p.length * (air ? 1 : 0.4 + f),
        W = p.width * (air ? 1 : 0.4 + 1.55 * f)
      const edge = sat(
        (22 -
          Math.max(Math.abs(p.x - bed.cx), Math.abs(p.z - bed.cz)) -
          0.5 * L) *
          0.38,
      )
      if (edge < 0.01 || opacity < 0.003) continue
      const tint = light * (air ? 0.89 : 0.68 + 0.32 * f)
      for (let i = 0; i < rows; i++) {
        const u = i / (rows - 1),
          along = (u - 0.5) * L
        const curl = W * (air ? 0.21 : 0.13) * Math.sin(4.1 * u - angle)
        for (let j = 0; j < cols; j++) {
          const v = j / (cols - 1),
            across = (v - 0.5) * W + curl
          const x = p.x + along * dx + dz * across,
            z = p.z + along * dz - dx * across
          const y = groundAt(bed, x, z)
          const height =
            p.lift *
            phase *
            (0.64 + 0.36 * Math.sin(5 * u + angle)) *
            (1 - Math.abs(v - 0.5))
          const a = (drawn * rows + i) * cols + j
          pos.setXYZ(a, x, y + 0.028 + height, z)
          rgba.setXYZW(a, tint, tint * 0.515, tint * 0.215, opacity * edge)
        }
      }
      drawn++
    }
    // A short granular tongue shares this stream and its texture.
    // Sampling each vertex against the displaced surface keeps the
    // tail on the crest and the wider head against the descending face.
    const flow = bed.avalanche
    const start = drawn
    if (flow)
      for (let k = 0; k < flow.count && drawn - start < flows; k++) {
        const a = flow.pool[k]
        const r = Math.hypot(a.vx, a.vz)
        const gain = sat(a.age * 17) * sat((1.54 - a.age) * 3.65) * sat(r * 3)
        if (gain < 0.025) continue
        const dx = a.vx / r,
          dz = a.vz / r
        const weight = sat(a.mass * 41)
        const L = a.length,
          W = (0.212 + 0.323 * weight) * (1 + 0.34 * a.distance)
        const lip = groundAt(bed, a.x, a.z, true)
        const sun = g.wakeLight?.at(a.x, lip + 0.064, a.z, 0.27) ?? 1
        const tint = light * (0.39 + 0.56 * sun)
        const alpha = (0.48 + 0.46 * weight) * gain
        for (let i = 0; i < rows; i++) {
          const u = i / (rows - 1),
            along = (u - 0.71) * L
          const curl = 0.137 * Math.sin(5 * u + a.seed + a.age * 7)
          const head = 0.43 + 0.75 * u
          for (let j = 0; j < cols; j++) {
            const v = j / (cols - 1)
            const across = W * (head * (v - 0.5) + curl)
            const x = a.x + dx * along + dz * across,
              z = a.z + dz * along - dx * across
            const y = groundAt(bed, x, z, true)
            const index = (drawn * rows + i) * cols + j
            const height =
              0.026 + weight * (0.01 + 0.041 * u) * (1 - Math.abs(v - 0.5))
            pos.setXYZ(index, x, y + height, z)
            rgba.setXYZW(
              index,
              tint * 1.12,
              tint * 0.589,
              tint * 0.269,
              alpha * (0.53 + 0.63 * u),
            )
          }
        }
        drawn++
      }
    mesh.visible = drawn > 0
    geo.setDrawRange(0, drawn * (rows - 1) * (cols - 1) * 6)
    if (drawn) {
      pos.clearUpdateRanges()
      rgba.clearUpdateRanges()
      pos.addUpdateRange(0, drawn * rows * cols * 3)
      rgba.addUpdateRange(0, drawn * rows * cols * 4)
      pos.needsUpdate = rgba.needsUpdate = true
    }
  }
}
