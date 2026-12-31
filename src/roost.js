import { softenSheet } from './curtain.js'
import { saltation } from './saltation.js'
import { tyreLoad } from './treads.js'
import {
  BufferAttribute,
  DataTexture,
  MeshBasicMaterial,
  MeshBasicNodeMaterial,
  RepeatWrapping,
  LinearFilter,
  LinearMipmapLinearFilter,
  DoubleSide,
  DynamicDrawUsage,
} from 'three/webgpu'
import { groundAt } from './spindrift.js'

const clamp = (v) => Math.min(1, Math.max(0, v))
const smooth = (v) => v * v * (3 - 2 * v)
const ramp = (a, b, x) => smooth(clamp((x - a) / (b - a)))

// Bake a seamless mixture of coarse clumps, dragged grains and pinholes.
// The field is sampled along distance travelled, rather than screen space.
export function sandClumps() {
  const n = 256,
    data = new Uint8Array(n * n * 4)
  let rng = 48179
  const random = () =>
    (rng = (Math.imul(1664525, rng) + 1013904223) >>> 0) / 4294967296
  const jitter = Float32Array.from({ length: n * n }, random)
  function sample(x, z, dx, dz) {
    const u = x / dx,
      v = z / dz,
      i = u | 0,
      j = v | 0,
      a = smooth(u - i),
      b = smooth(v - j)
    const k = j * dz * n,
      h = ((j + 1) * dz * n) % (n * n),
      p = i * dx,
      q = ((i + 1) * dx) % n
    return (
      (jitter[k + p] * (1 - a) + jitter[k + q] * a) * (1 - b) +
      (jitter[h + p] * (1 - a) + jitter[h + q] * a) * b
    )
  }
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const k = 4 * (j * n + i)
      const s =
        sample(i, j, 32, 32) * 0.36 +
        sample(i, j, 8, 16) * 0.29 +
        sample(i, j, 2, 8) * 0.17 +
        random() * 0.18
      const grit = clamp(1.09 - s * 0.43 + 0.16 * random())
      data[k] = data[k + 1] = data[k + 2] = Math.round(255 * grit)
      data[k + 3] = Math.round(
        255 * ramp(0.31, 0.73, s) * (0.46 + 0.54 * random()),
      )
    }
  const map = new DataTexture(data, n, n)
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.wrapS = map.wrapT = RepeatWrapping
  map.needsUpdate = true
  return map
}

// Simulate a cross section through the stream of high-mass grains. Keep
// samples in the vehicle's existing four wheel buffers. Neighbouring rows
// only join when the same wheel has stayed in contact with the surface.
export function sandFans(g, mobile, gpu = false) {
  const clods = saltation(g, mobile)
  const spray = g.sandSpray,
    bed = g.terrain.surface
  spray.skips = clods.mesh
  const { geometry: geo, mesh, positions, indices, uv } = spray
  const cols = 10,
    rows = positions.length / (3 * 4 * cols)
  const rgba = new BufferAttribute(
    new Float32Array((positions.length / 3) * 4),
    4,
  ).setUsage(DynamicDrawUsage)
  if (!Number.isInteger(rows)) throw Error('Unexpected sand stream geometry')
  geo.deleteAttribute('aOpacity')
  geo.setAttribute('color', rgba)
  const streams = [geo.attributes.position, geo.attributes.uv, rgba, geo.index]
  const mat = new (gpu ? MeshBasicNodeMaterial : MeshBasicMaterial)({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    map: sandClumps(),
    fog: false,
  })
  softenSheet(mat, gpu)
  mat.forceSinglePass = true
  mesh.material = mat
  mesh.name = 'Ballistic sand fans'
  mesh.renderOrder = 8
  mesh.receiveShadow = false
  mesh.visible = false
  // Once launched, each cross section keeps its shape and texture
  // coordinates. Reuse them through flight, including changes of camera.
  const rippleAt = new Float64Array(rows * 4 * cols)
  const grainU = new Float32Array(rippleAt.length)
  const stores = Array.from({ length: 4 }, (_, wheel) => ({
    pool: Array.from({ length: rows }, (_, j) => ({
      offset: (wheel * rows + j) * cols,
    })),
    first: 0,
    size: 0,
    linked: false,
    distance: 0,
    last: -1,
  }))
  const wind = g.terrain.sand.uWind.value
  const clear = spray.clear.bind(spray)
  let body
  spray.clear = () => {
    clods.clear()
    for (const s of stores) {
      s.size = 0
      s.first = 0
      s.linked = false
      s.last = -1
      s.distance = 0
    }
    mesh.visible = false
    clear()
  }
  // Precompute variation across the width of each fan.
  const slices = Array.from({ length: cols }, (_, i) => {
    const f = i / (cols - 1)
    return {
      f,
      kick: 0.16 + 0.84 * f,
      density: Math.pow(1 - f, 0.83) * ramp(0, 0.22, f),
      reach: 0.21 + f * 0.79,
    }
  })
  spray.update = (
    dt,
    contacts,
    speed,
    gas,
    slip,
    brake,
    heading,
    bike,
    landing,
    driving,
  ) => {
    if (!dt || g.photo.active || g.paused) return
    if (body !== g.view || g.extreme.destroyed || g.choosing) {
      body = g.view
      spray.clear()
      if (g.extreme.destroyed || g.choosing) return
    }
    const time = bed.time
    const fx = heading.x * driving,
      fz = heading.z * driving
    const skid = clamp(Math.abs(slip) * 2.36 + brake * clamp(speed / 8))
    const digging = clamp(gas) * (1 - clamp(speed / 7))
    const motion = clamp(speed / 30)
    const pressure = tyreLoad(g.psi)
    const soil = g.vehicle?.soil
    const sun = g.sunDir,
      day =
        (0.085 + 0.915 * ramp(-0.15, 0.21, sun.y)) *
        (1 - 0.85 * (g.timeOfDay?.state?.night || 0))
    const eye = g.chase.camera.position,
      car = g.renderPos
    const vx = car.x - eye.x,
      vy = car.y - eye.y,
      vz = car.z - eye.z
    const back =
      day *
      ramp(
        -0.2,
        0.95,
        (sun.x * vx + sun.y * vy + sun.z * vz) /
          Math.max(0.1, Math.hypot(vx, vy, vz)),
      )
    const pigment = g.airborneColor
    let count = 0,
      pairs = 0
    for (let w = 0; w < 4; w++) {
      const front = w < 2,
        a = contacts[w],
        b = bike ? contacts[w ^ 1] : a,
        s = stores[w]
      const duration = front ? 0.38 : 0.6
      while (s.size > 0 && time - s.pool[s.first].time > duration) {
        s.first = (s.first + 1) % rows
        s.size--
      }
      const loose = clamp(a.surfaceSoftness ?? a.softness ?? 0)
      const tyre = soil?.wheels[w]
      const flow = tyre?.flow ?? skid
      const support = tyre ? clamp(tyre.press * 1.17) : 1
      const side = bike ? (front ? 1 : -1) : Math.sign(a.x)
      const driver = clamp(
        (motion * (0.58 + 0.28 * gas) +
          digging * 0.91 +
          skid * 0.29 +
          flow * 0.57 +
          landing) *
          (0.45 + 0.92 * loose),
      )
      const force = clamp(
        driver *
          (front ? 0.39 + 0.57 * flow : 0.78 + 0.26 * flow) *
          (bike ? 0.8 : 1) *
          (1 + 0.13 * pressure) *
          (0.35 + 0.65 * support),
      )
      const live =
        a.contact &&
        b.contact &&
        (!bike || w % 2 === 0) &&
        (speed > 1.25 || digging > 0.16) &&
        force > 0.042
      if (live) {
        const x = (a.contactX + b.contactX) * 0.5,
          y = (a.contactY + b.contactY) * 0.5,
          z = (a.contactZ + b.contactZ) * 0.5
        const old = s.size ? s.pool[(s.first + s.size - 1) % rows] : null
        const delta = old ? Math.hypot(x - old.x, z - old.z) : 0
        if (delta > 7) {
          s.first = 0
          s.size = 0
          s.linked = false
        }
        // Cap emission at 75 Hz, even on 144 Hz monitors.
        if (!s.linked || time - s.last >= 1 / 75 || delta > 0.62) {
          if (s.size === rows) {
            s.first = (s.first + 1) % rows
            s.size--
          }
          const r = s.pool[(s.first + s.size++) % rows]
          const drift = tyre
            ? clamp(0.49 * Math.abs(tyre.shear) + flow * 0.65)
            : clamp(Math.abs(slip) * 2.45)
          s.distance += (delta > 7 ? 0 : delta) + digging * 0.052
          // Steered front tyres and the sliding rear wheels see different
          // directions. Follow each wheel, including a countersteer.
          const sweep = tyre ? driving * tyre.shear : -Math.sign(slip)
          const kick = side * (1 - 0.72 * drift) + sweep * drift
          r.head =
            !s.linked ||
            !old ||
            Math.abs(kick - old.kick) > 0.63 ||
            fx * old.fx + fz * old.fz < 0.54
          r.land = 0
          r.landed = 0
          r.time = s.last = time
          r.x = x
          r.y = y - (tyre?.sink || 0) * 0.48
          r.z = z
          r.side = side
          r.kick = kick
          r.seed = s.distance * 1.7 + w * 2.31
          const variation =
            1 +
            0.075 * Math.sin(r.seed * 0.62) +
            0.042 * Math.sin(r.seed * 1.51)
          const angle = a.steer || 0,
            sn = Math.sin(angle),
            cs = Math.cos(angle)
          r.fx = fx * cs + fz * sn
          r.fz = fz * cs - fx * sn
          r.flow = flow
          r.spread = front ? 0.83 : 1
          r.churn =
            0.73 + 0.27 * Math.sin(r.seed * 2.47 + 0.41 * Math.cos(r.seed * 5))
          r.force = force
          r.lateral = (1.16 + force * 5.83 + flow * 1.63) * kick * variation
          r.speed = (1.62 + force * (4.9 + 2 * digging)) * variation
          r.lift = (1.09 + force * (4.16 + 1.88 * r.churn)) * r.spread
          // A slipping powered tyre slings grains backwards. A brake-locked
          // tread pushes a shorter, broader fan past its shoulders.
          const spin = tyre?.spinSlip || 0,
            locked = tyre?.brakeSlip || 0
          const scoop = front
            ? 0
            : clamp(
                (tyre?.shed || 0) * 0.72 +
                  (tyre?.churn || 0) * 0.34 +
                  landing * 0.13,
              )
          r.speed *= 1 + 0.49 * spin - 0.89 * locked + 0.28 * scoop
          const release = clamp(tyre?.bank || 0) * skid
          r.lift *= 1 + 0.24 * scoop + 0.13 * release
          r.lateral *= 1 + 0.2 * release
          r.lateral *= 1 + 0.21 * locked - 0.16 * spin
          r.lift *= 1 + 0.18 * spin - 0.21 * locked
          r.u = s.distance * 0.33
          r.jitter = Math.sin(r.seed * 1.67) * 0.024
          for (let i = 0; i < cols; i++) {
            rippleAt[r.offset + i] =
              0.046 * Math.sin(i * 4.1 + r.seed * 2.67) +
              0.036 * Math.sin(r.seed * 3.5 - i * 1.7)
            grainU[r.offset + i] =
              r.u + 0.064 * Math.sin(slices[i].f * 4 + r.seed)
          }
          r.nx = a.normalX
          r.nz = a.normalZ
          r.ny = Math.max(0.25, a.normalY)
          clods.launch(
            w,
            r,
            tyre,
            bike,
            r.head ? 0 : delta,
            r.head ? dt : time - old.time,
            landing,
          )
          s.linked = true
        }
      } else s.linked = false
      let previous = 0
      for (let j = 0; j < s.size; j++) {
        const p = s.pool[(s.first + j) % rows],
          age = time - p.time
        const q = age / duration,
          d = (1 - Math.exp(-1.41 * age)) / 1.41
        const gravity = 4.905 * age * age
        const opacity =
          clamp(p.force * 1.18 + 0.09) *
          (0.6 + 0.4 * p.churn) *
          (1 - ramp(0.28, 1, q)) *
          ramp(-0.007, 0.036, age)
        let visible = 0
        const start = count
        for (let i = 0; i < cols; i++) {
          const { kick, density, reach, f } = slices[i]
          const lateral =
            d * p.lateral * reach + p.kick * (bike ? 0.065 : 0.167)
          const drag = d * p.speed * (0.58 + 0.42 * kick)
          const ox = p.fz * lateral - p.fx * drag + 0.56 * wind.x * age * age
          const oz = -p.fx * lateral - p.fz * drag + 0.56 * wind.y * age * age
          const x = p.x + ox,
            z = p.z + oz
          const y0 = p.y - (ox * p.nx + oz * p.nz) / p.ny
          const ripple = rippleAt[p.offset + i]
          const rise = d * p.lift * (kick + p.jitter + ripple) - gravity
          const floor = groundAt(bed, x, z)
          const y = y0 + rise + 0.025
          // Disappear where the ballistic arc strikes the actual slope.
          const gap = y - floor
          const bit = 1 << i
          const hit =
            floor < -900 || p.landed & bit ? 0 : ramp(0.016, 0.176, gap)
          // Once a grain has hit a rising slope, it cannot reappear on
          // the far side. Only the fixed-step transport writes to the bed.
          if (gap > 0.077) p.land |= bit
          if (!(p.landed & bit) && age > 0.07 && gap < 0.022 && p.land & bit) {
            p.landed |= bit
          }
          const alpha =
            hit *
            (j === 0 || p.head ? 0.07 : 1) *
            density *
            opacity *
            (front ? 0.79 : 1) *
            (1.24 + 0.42 * p.flow)
          const lit =
            (0.235 + 0.46 * f + 0.14 * (1 - q)) *
            (0.77 + 0.37 * p.churn + 2 * ripple)
          const sunlit = g.wakeLight?.terrain(x, y, z) ?? 1
          const value = day * lit * (0.48 + 0.52 * sunlit)
          const glow =
            sunlit * back * (0.038 + 0.39 * f) * (0.5 + 0.5 * (1 - q))
          const k = count++
          positions[3 * k] = x
          positions[3 * k + 1] = Math.max(y, floor + 0.009)
          positions[3 * k + 2] = z
          rgba.setXYZW(
            k,
            value * pigment.r * 1.01 + glow,
            value * pigment.g + glow * 0.62,
            value * pigment.b * 0.96 + glow * 0.31,
            alpha,
          )
          if (alpha > 0) visible |= bit
          uv[k * 2] = grainU[p.offset + i]
          uv[k * 2 + 1] = f + 0.54 * age
        }
        if (j > 0 && !p.head && (visible || previous)) {
          // A faded vertex can still shade a neighbouring triangle.
          // Discard a face only when all three corners have zero alpha.
          const common = visible | (previous >> 1)
          const first = common | previous
          const second = common | (visible >> 1)
          for (let i = 0; i < cols - 1; i++) {
            const a = start + i,
              b = a - cols
            if (first & (1 << i)) {
              indices[pairs++] = b
              indices[pairs++] = a
              indices[pairs++] = b + 1
            }
            if (second & (1 << i)) {
              indices[pairs++] = b + 1
              indices[pairs++] = a
              indices[pairs++] = a + 1
            }
          }
        }
        previous = visible
      }
    }
    clods.update(day)
    geo.setDrawRange(0, pairs)
    mesh.visible = pairs > 0
    if (pairs) {
      for (const attr of streams) {
        attr.clearUpdateRanges()
        attr.addUpdateRange(
          0,
          attr === geo.index ? pairs : count * attr.itemSize,
        )
        attr.needsUpdate = true
      }
    }
  }
}
