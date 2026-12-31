import { cutLog } from './cut-log.js'
import { fallout } from './fallout.js'
import { bowWave, encodeHeight, elevation } from './bow.js'
import {
  DataTexture,
  LinearFilter,
  RepeatWrapping,
  Vector4,
} from 'three/webgpu'

const clamp = (v) => Math.max(0, Math.min(1, v))
const smooth = (t) => t * t * (3 - 2 * t)
const wrap = (x, n) => x - Math.floor(x / n) * n
const blank = new Uint32Array(new Uint8Array([128, 0, 128, 128]).buffer)[0]
const zero = () => ({ valid: false, x: 0, z: 0, turn: 0 })

// The persistent sand bed supplies suspension heights. This second, finer
// grid represents the individual lugs, loose edges and sideways smearing of
// fresh tracks. Its origin is fixed in the world. Only the rows/columns
// that enter the 20 m square are cleared when it moves.
export function treadLayer(u, mobile) {
  const n = mobile ? 320 : 512
  const metres = 20,
    scale = n / metres
  const data = new Uint8Array(n * n * 4),
    cells = new Uint32Array(data.buffer)
  const map = new DataTexture(data, n, n)
  map.wrapS = map.wrapT = RepeatWrapping
  map.magFilter = map.minFilter = LinearFilter
  map.generateMipmaps = false
  cells.fill(blank)
  map.needsUpdate = true
  const area = new Vector4(0, 0, 1 / metres, 0)
  u.uTreadField = { value: map }
  u.uTreadBox = { value: area }
  let dirty = false
  let next = 0,
    active = 0
  const origin = (v) => Math.round((v * scale) / 8) * 8
  const bow = bowWave(cells, data, n, scale, slopes)
  function publish() {
    map.sandRows?.stage()
    map.needsUpdate = true
  }
  function dress(g) {
    const had = bow.release()
    if (bow.draw(g) || had) publish()
  }
  function reset() {
    bow.release()
    cells.fill(blank)
    if (map.sandRows) map.sandRows.full = true
    area.w = 0
    active = 0
    dirty = true
  }
  function erase(row, first, end) {
    const rows = map.sandRows?.dirty
    let k = row * n + first
    const stop = row * n + end
    if (rows) {
      // The leading strip is often untouched sand. Keep clean rows
      // off the transfer list even when the window moves sideways.
      while (k < stop && cells[k] === blank) k++
      if (k === stop) return
      rows[row] = 1
    }
    cells.fill(blank, k, stop)
  }
  function center(x, z, time) {
    if (bow.release()) dirty = true
    const ix = origin(x),
      iz = origin(z)
    if (active && time - next > 180) reset()
    if (area.w) {
      const oldX = Math.round(area.x * scale),
        oldZ = Math.round(area.y * scale)
      const dx = ix - oldX,
        dz = iz - oldZ
      if (!dx && !dz) return
      if (Math.abs(dx) >= n || Math.abs(dz) >= n) reset()
      else {
        if (dz) {
          const row = Math.min(oldZ, iz) + n / 2
          for (let j = 0; j < Math.abs(dz); j++) {
            erase(wrap(row + j, n), 0, n)
          }
        }
        if (dx) {
          const first = wrap(Math.min(ix, oldX) + n / 2, n)
          const last = first + Math.abs(dx)
          for (let j = 0; j < n; j++) {
            erase(j, first, Math.min(last, n))
            if (last > n) erase(j, 0, last - n)
          }
        }
        dirty = true
      }
    }
    area.set(ix / scale, iz / scale, 1 / metres, 1)
  }
  function sweep(p, time) {
    // Signed distance from the swept contact patch. The leading edge
    // rolls sand to the outside of a slide, the trailing edge crumbles.
    const { x, z, ux, uz, travel, half, depth, slip, roll, slide, bike } = p
    const x0 = x - ux * travel,
      z0 = z - uz * travel
    const bank = p.bank || 0
    const pad = half + 0.31 + bank * 0.147
    const firstX = Math.floor((Math.min(x, x0) - pad) * scale)
    const firstZ = Math.floor((Math.min(z, z0) - pad) * scale)
    const lastX = Math.ceil((Math.max(x, x0) + pad) * scale)
    const lastZ = Math.ceil((Math.max(z, z0) + pad) * scale)
    const uxCell = ux / scale,
      uzCell = uz / scale
    // The buggy's open paddle grooves, the pickup's staggered shoulders
    // and the finer bike knobs use the same four packed texture channels.
    // Each pitch completes a whole number of periods every 20 m.
    const paddle = p.body === 'buggy'
    const truck = p.body === 'pickup'
    const pitch = bike ? 6.5 : paddle ? 4.25 : truck ? 5.15 : 5.55
    const stagger = paddle ? 0.015 : truck ? 0.22 : bike ? 0.175 : 0.11
    const rake = (paddle ? 0.24 : truck ? 0.15 : 0.39) / half
    const base = p.phase * pitch
    const lug = depth * (0.206 + 0.094 * (1 - p.soft)) * (1 - slip * 0.92)
    const jitterScale = 0.019 + 0.031 * slip
    const left = bank * Math.max(0, -slide)
    const right = bank * Math.max(0, slide)
    const widthL = 0.126 + slip * 0.069 + 0.084 * left
    const widthR = 0.126 + slip * 0.069 + 0.084 * right
    // Beyond this shoulder even the widest jittered ridge is zero.
    const reach =
      half * 1.1 + Math.max(widthL, widthR) * 1.57 + 0.5 * jitterScale
    const start = wrap(firstX, n)
    for (let j = firstZ; j <= lastZ; j++) {
      const row = wrap(j, n) * n
      const rz = (j + 0.5) / scale - z0,
        rx = (firstX + 0.5) / scale - x0
      let along = rx * ux + rz * uz,
        across = rx * uz - rz * ux
      for (
        let i = firstX, col = start;
        i <= lastX;
        i++,
          along += uxCell,
          across += uzCell,
          col = col + 1 === n ? 0 : col + 1
      ) {
        const ends = Math.max(-along, along - travel, 0)
        if (ends >= 0.225 || Math.abs(across) > reach) continue
        const side = across < 0 ? -1 : 1
        const k = 4 * (row + col)
        // Fine irregular edges do not change when a chunk is streamed.
        const hash = (Math.imul(i, 92837111) ^ Math.imul(j, 689287499)) | 0
        const jitter =
          (Math.imul(hash ^ (hash >>> 13), 1540483477) >>> 20) / 4096 - 0.5
        const d = Math.abs(across) + jitter * jitterScale
        const toe = 1 - smooth(clamp((ends - 0.035) / 0.19))
        const profile = 1 - smooth(clamp((d - half * 0.58) / (half * 0.53)))
        let h = 0,
          pressure = 0
        if (profile > 0.012) {
          // Offset shoulder lugs on alternating sides of the tyre.
          const phase = base + pitch * along * roll + stagger * side + rake * d
          const edge = Math.abs(phase - Math.floor(phase) - 0.5)
          const block = 1 - smooth(clamp((edge - 0.138) / 0.19))
          const centerLine = paddle ? 0 : 1 - smooth(clamp(d / 0.045))
          const tread = (block - 0.47) * 1.55 + centerLine * 0.31
          h = -(depth + lug * tread) * toe * profile
          pressure = clamp(
            (0.554 + depth * 2.47 + 0.438 * tread * (1 - slip) + 0.08 * slip) *
              profile *
              toe,
          )
        } else {
          const thrown = side > 0 ? right : left
          const force = 1 + side * slide * 0.64 + 0.29 * thrown
          const width = side > 0 ? widthR : widthL
          const rim = 1 - Math.abs(d - half * 1.1 - width * 0.57) / width
          if (rim <= 0) continue
          h =
            depth *
            toe *
            smooth(rim) *
            force *
            (0.49 + 0.35 * jitter + 0.12 * thrown)
        }
        const old = elevation[data[k]]
        // Retain the larger cut over overlapping samples. A subsequent
        // axle can compress an earlier rut but won't dig without bound.
        if (h < 0) {
          if (old <= h) continue
          data[k + 1] = Math.round(255 * pressure)
        } else if (old < 0 || old >= h) continue
        const nextHeight = encodeHeight(h)
        if (data[k] !== nextHeight) {
          data[k] = nextHeight
          slopes(row + col)
        } else if (map.sandRows) map.sandRows.dirty[row / n] = 1
        dirty = true
      }
    }
    active = 1
    next = time
  }
  // The same 256 encoded heights are compared thousands of times while
  // sweeping four contact patches. Store the exact signed derivatives
  // for this resolution, including the nonlinear raised sand profile.
  const gradient = new Uint8Array(256 * 256)
  for (let i = 0; i < gradient.length; i++) {
    const slope = (elevation[i >> 8] - elevation[i & 255]) * (scale * 63.5)
    gradient[i] = 128 + Math.round(Math.max(-127, Math.min(127, slope)))
  }
  // A single height only enters the central differences at its four
  // neighbours. Recompute those components immediately, including wrapped
  // edges. Overlaps then see the latest height in every direction.
  function slopes(cell) {
    const x = cell % n,
      k = 4 * cell,
      h = data[k]
    if (map.sandRows) map.sandRows.dirty[(cell - x) / n] = 1
    const stride = n * 4,
      len = data.length
    const left = x === 0 ? k + stride - 4 : k - 4
    const right = x === n - 1 ? k - stride + 4 : k + 4
    const up = k < stride ? k + len - stride : k - stride
    const down = k + stride >= len ? k - len + stride : k + stride
    data[left + 2] = gradient[(data[x < 2 ? k + stride - 8 : k - 8] << 8) | h]
    data[right + 2] =
      gradient[(h << 8) | data[x + 2 >= n ? k - stride + 8 : k + 8]]
    data[up + 3] =
      gradient[
        (data[k < 2 * stride ? k + len - 2 * stride : k - 2 * stride] << 8) | h
      ]
    data[down + 3] =
      gradient[
        (h << 8) |
          data[k + 2 * stride >= len ? k - len + 2 * stride : k + 2 * stride]
      ]
  }
  function finish() {
    if (dirty) publish()
    dirty = false
  }
  // Match the two-scale displacement used by the GL and GPU vertices.
  // Only dense near-ground parcels need this second, finer height lookup.
  function heightAt(x, z, base) {
    const edge = Math.max(Math.abs(x - area.x), Math.abs(z - area.y))
    if (!area.w || edge >= 8.4) return base
    const u = x * scale - 0.5,
      v = z * scale - 0.5
    const i = Math.floor(u),
      j = Math.floor(v),
      dx = u - i,
      dz = v - j
    const a = wrap(i, n) * 4,
      b = a + 4 === 4 * n ? 0 : a + 4
    const c = wrap(j, n) * n * 4,
      d = c + n * 4 === n * n * 4 ? 0 : c + n * 4
    const near = data[c + a] + (data[c + b] - data[c + a]) * dx
    const far = data[d + a] + (data[d + b] - data[d + a]) * dx
    const raw = (near + (far - near) * dz - 128) * (0.12 / 127)
    if (Math.abs(raw) <= 0.002) return base
    const h = raw + 2 * Math.max(0, raw - 0.074)
    const f =
      (0.53 + 0.33 * smooth(clamp((h - 0.012) / 0.086))) *
      smooth(clamp((Math.abs(raw) - 0.002) / 0.014)) *
      (1 - smooth(clamp((edge - 4.8) / 3.6)))
    return base + (h - base) * f
  }
  return { center, sweep, finish, reset, map, area, dress, heightAt }
}

// Resolve each ground contact once per simulation update. A bike's two
// virtual wheels at each axle share a single visual and physical groove.
// Deflated tyres present a wider patch. Pressure is read from the live
// gauge during inflation and deflation, including well away from presets.
export function tyreLoad(psi) {
  if (!Number.isFinite(psi)) return 0
  return Math.max(-1, Math.min(1, (psi - 22) / (psi < 22 ? 7 : 13)))
}
export function contactPatches(g, bed, detail) {
  const rain = fallout(bed)
  const log = (bed.cutLog = cutLog())
  const previous = Array.from({ length: 4 }, zero)
  const oldClear = bed.clear.bind(bed)
  bed.clear = () => {
    rain.clear()
    log.clear()
    previous.forEach((p) => {
      p.valid = false
      p.turn = 0
    })
    detail.reset()
    oldClear()
  }
  const path = {}
  return (dt, cx, cz, wheels, speed, throttle, bike, braking, slip, hard) => {
    rain.advance()
    log.begin(cx, cz, bed.time)
    detail.center(cx, cz, bed.time)
    const soil = g.vehicle.soil
    const heading = bed.uniforms.uHeading.value
    const hx = soil?.hx ?? heading.x,
      hz = soil?.hz ?? heading.y
    const wheelbase = g.settings.vehicle.body
    const impact = g.vehicle.telemetry.landingImpact || 0
    const load = tyreLoad(g.psi)
    for (let index = 0; index < 4; index++) {
      const prev = previous[index]
      const w = wheels[index],
        partner = bike ? wheels[index ^ 1] : w
      if (!w?.contact || !partner?.contact || (bike && index % 2)) {
        prev.valid = false
        continue
      }
      const x = (w.contactX + partner.contactX) * 0.5,
        z = (w.contactZ + partner.contactZ) * 0.5
      if (hard(x, z) > 0.45 || !Number.isFinite(x + z)) {
        prev.valid = false
        continue
      }
      const dx = x - prev.x,
        dz = z - prev.z
      const travel = prev.valid ? Math.hypot(dx, dz) : 0
      prev.x = x
      prev.z = z
      prev.valid = true
      if (travel > Math.max(3, dt * speed * 2 + 1)) continue
      const rotation = soil?.wheels[index]
      const spin =
        rotation?.spinSlip ?? clamp(throttle) * (1 - clamp(speed / 6))
      if (travel < 0.002 && spin < 0.2) continue
      const front = index < 2
      const angle = w.steer || 0
      const fx = hx * Math.cos(angle) + hz * Math.sin(angle)
      const fz = hz * Math.cos(angle) - hx * Math.sin(angle)
      const ux = travel > 0.001 ? dx / travel : fx,
        uz = travel > 0.001 ? dz / travel : fz
      const lateral = Math.max(-1, Math.min(1, (ux * fz - uz * fx) * 2.4))
      const tyre = soil?.wheels[index]
      const paired = bike ? soil?.wheels[index ^ 1] : tyre
      const normalLoad = tyre
        ? clamp((tyre.load + paired.load) * 0.31)
        : clamp(0.28 + 1.6 * (w.compression || 0) + impact * 0.72)
      const soft = clamp(
        0.16 + 0.86 * (w.surfaceSoftness ?? w.softness ?? 0.35),
      )
      const bank = tyre ? clamp((tyre.bank + paired.bank) * 0.5) : 0
      const scrape = tyre
        ? Math.max(bank * 0.9, (tyre.scour + paired.scour) * 0.5)
        : clamp(
            Math.max(
              Math.abs(slip) * 1.17,
              Math.abs(lateral) * 0.9,
              braking * clamp(speed / 7) * (front ? 0.55 : 1),
            ),
          )
      const roll = rotation?.rolling
        ? Math.max(
            -1.9,
            Math.min(1.9, (dt * rotation.treadSpeed) / Math.max(0.05, travel)),
          )
        : clamp(
            Math.abs(ux * fx + uz * fz) * (1 - braking * (front ? 0.37 : 0.91)),
          )
      const slope = (w.normalX || 0) * uz - (w.normalZ || 0) * ux
      const patch =
        (bike ? 0.095 : wheelbase === 'buggy' ? 0.195 : 0.172) +
        soft * (0.032 + 0.12 * scrape) +
        normalLoad * 0.012
      const half = patch * (1 - load * (0.073 + 0.092 * soft))
      const depth = tyre
        ? Math.min(0.114, (tyre.cut + paired.cut) * 0.5)
        : Math.min(
            0.105,
            (0.027 + soft * 0.078 + 0.017 * scrape + 0.018 * spin) *
              (0.77 + 0.42 * normalLoad) *
              (front ? 0.73 : 1) *
              (1 + load * (0.09 + soft * 0.145)),
          )
      Object.assign(path, {
        x,
        z,
        ux,
        uz,
        travel,
        roll,
        bike,
        front,
        half,
        depth,
        soft,
        spin,
        phase: rotation?.rolling
          ? (rotation.turn - travel * roll) % 20
          : prev.turn,
        body: wheelbase,
        bank,
        slide: Math.max(
          -1,
          Math.min(
            1,
            (tyre ? 0.43 * lateral + 0.7 * tyre.shear : lateral) + slope * 0.56,
          ),
        ),
        slope,
        slip: scrape,
      })
      bed.stamp(path)
      rain.cast(path, w, tyre, index)
      detail.sweep(path, bed.time)
      log.add(path)
      prev.turn = (prev.turn + travel * roll + spin * dt * 3) % 20
    }
    detail.finish()
  }
}

// Reuse the existing 193 × 193 patch. Spend half of each axis on the
// inner 12 metres at 12.5 cm intervals. Keep the endpoints and every
// two-metre terrain sample aligned to the adjacent triangles.
export const patchGrid = Float32Array.from({ length: 193 }, (_, i) => {
  const t = i - 96,
    d = Math.abs(t)
  const metres =
    d <= 48 ? d / 8 : d <= 72 ? 6 + (d - 48) / 4 : 12 + (d - 72) / 2
  return 12 + (Math.sign(t) * metres) / 2
})

// Evaluate tracks on fixed vehicle ticks, even if a phone presents 20 Hz
// or a monitor presents 144 Hz. Never sweep across a warp or a jump.
export function trackStepper(g, bed, settle, paint) {
  let elapsed = 0
  const clear = bed.clear.bind(bed)
  bed.clear = () => {
    elapsed = 0
    clear()
  }
  return (dt, ctrl, hard) => {
    const car = g.vehicle,
      t = car.telemetry
    bed.time += dt
    settle(dt)
    elapsed += dt
    if (elapsed < 1 / 30) return
    const p = car.body.translation()
    paint(
      elapsed,
      p.x,
      p.z,
      car.wheels,
      t.speed,
      ctrl.throttle,
      g.settings.vehicle.body === 'moto',
      Math.max(ctrl.handbrake, ctrl.brake),
      t.slipAngle,
      hard,
    )
    elapsed = 0
  }
}
