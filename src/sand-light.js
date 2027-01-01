// A world-locked, periodic noise tile. Four bands are sampled together so
// there is no per-pixel octave loop. Neither the ripple field nor the noise
// changes when a terrain chunk recycles.
import { rockShade } from './rock-shade.js'
import {
  DataTexture,
  RepeatWrapping,
  LinearFilter,
  LinearMipmapLinearFilter,
  Vector4,
} from 'three/webgpu'
export function windNoise() {
  const n = 128,
    data = new Uint8Array(n * n * 4)
  let s = 671309
  for (let band = 0; band < 4; band++) {
    const size = [8, 16, 32, 64][band]
    const values = Float32Array.from({ length: size * size }, () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0
      return s / 4294967296
    })
    const value = (x, y) => values[(y % size) * size + (x % size)]
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const x = (i * size) / n,
          y = (j * size) / n,
          a = x | 0,
          b = y | 0
        const u = (x - a) ** 2 * (3 - 2 * (x - a)),
          v = (y - b) ** 2 * (3 - 2 * (y - b))
        const low = value(a, b) * (1 - u) + value(a + 1, b) * u
        const high = value(a, b + 1) * (1 - u) + value(a + 1, b + 1) * u
        data[4 * (j * n + i) + band] = Math.round(
          255 * (low + (high - low) * v),
        )
      }
  }
  const map = new DataTexture(data, n, n)
  map.wrapS = map.wrapT = RepeatWrapping
  map.generateMipmaps = true
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.needsUpdate = true
  return map
}

const n = 256,
  step = 0.375
// An overhead atlas for contact occlusion and elongated soft shadows.
// Project from actual instance transforms, before visibility compaction.
// The original high-tier shadow map supplies detail in the penumbra.
export function sandLight(g) {
  const pixels = new Uint8Array(n * n * 4)
  const map = new DataTexture(pixels, n, n)
  map.magFilter = map.minFilter = LinearFilter
  const area = new Vector4(0, 0, 1 / (n * step), 0)
  const u = g.terrain.sand
  u.uScatterShade = { value: map }
  u.uScatterBounds = { value: area }
  u.uWindNoise = { value: windNoise() }
  const field = g.rig.scene.getObjectByName('Desert fieldwork')
  let cx,
    cz,
    az,
    el,
    lastRegion,
    lastRocks,
    lastTime = -10
  function stamp(
    x,
    z,
    r,
    width,
    dx,
    dz,
    intensity,
    channel,
    fade = 0.45,
    edge = 1,
  ) {
    const reach = Math.sqrt(dx * dx + dz * dz)
    const ux = reach > 0 ? dx / reach : 1,
      uz = reach > 0 ? dz / reach : 0
    const pad = r + Math.max(0, width)
    const x0 = Math.max(0, Math.floor(x + Math.min(0, dx) - pad)),
      x1 = Math.min(n - 1, Math.ceil(x + Math.max(0, dx) + pad))
    const z0 = Math.max(0, Math.floor(z + Math.min(0, dz) - pad)),
      z1 = Math.min(n - 1, Math.ceil(z + Math.max(0, dz) + pad))
    // Every nearby plant and rock has a round ground contact. Avoid the
    // projected shadow calculation for these zero-length strokes.
    if (reach === 0) {
      const radius2 = r * r
      for (let j = z0; j <= z1; j++) {
        const row = (j + 0.5 - z) ** 2
        if (row >= radius2) continue
        for (let i = x0; i <= x1; i++) {
          const d = (i + 0.5 - x) ** 2 + row
          if (d >= radius2) continue
          const fall = Math.min(1, edge * (1 - d / radius2))
          const k = (j * n + i) * 4 + channel
          pixels[k] = Math.max(pixels[k], Math.floor(intensity * fall * fall))
        }
      }
      return
    }
    for (let j = z0; j <= z1; j++)
      for (let i = x0; i <= x1; i++) {
        const a = i + 0.5 - x,
          b = j + 0.5 - z
        const t = a * ux + b * uz,
          along = Math.min(reach, Math.max(0, t))
        const w = along / reach
        const d = (t - along) ** 2 + (a * uz - b * ux) ** 2
        const radius = r + width * w
        const fall = Math.min(1, edge * (1 - d / (radius * radius)))
        if (fall <= 0) continue
        const k = (j * n + i) * 4 + channel
        pixels[k] = Math.max(
          pixels[k],
          Math.floor(intensity * fall * fall * (1 - fade * w)),
        )
      }
  }
  function group(items, sun) {
    if (!items) return
    for (const obj of items.children) {
      if (
        !obj.isInstancedMesh ||
        obj.name === 'contact' ||
        !obj.count ||
        !obj.visible
      )
        continue
      if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox()
      const { min, max } = obj.geometry.boundingBox
      const m = obj.instanceMatrix.array
      // The woody crown occludes more light than a few isolated blades.
      // Use the same two atlas channels, including on shadowless phones.
      const density = /grass|seed/.test(obj.name)
        ? 0.23
        : /bush|brush|thorn/.test(obj.name)
          ? 0.46
          : 0.8
      for (let i = 0; i < obj.count; i++) {
        const k = i * 16
        const x = (m[k + 12] - area.x) / step,
          z = (m[k + 14] - area.y) / step
        if (x < -28 || z < -28 || x > n + 28 || z > n + 28) continue
        const radius =
          0.245 *
          ((max.x - min.x) * Math.hypot(m[k], m[k + 1], m[k + 2]) +
            (max.z - min.z) * Math.hypot(m[k + 8], m[k + 9], m[k + 10]))
        if (radius < 0.115 || radius > 9) continue
        const h = (max.y - min.y) * Math.hypot(m[k + 4], m[k + 5], m[k + 6])
        const scale = Math.min(1, radius * 2.4) * density
        stamp(x, z, 0.7 + (1.82 * radius) / step, 0, 0, 0, 210 * scale, 0)
        if (sun.y < 0.015) continue
        const len = (Math.min(12, h / Math.max(0.115, sun.y)) * 0.64) / step
        stamp(
          x,
          z,
          0.65 + (1.25 * radius) / step,
          Math.min(2, 0.12 * len),
          -sun.x * len,
          -sun.z * len,
          235 * scale,
          1,
        )
      }
    }
  }
  // The loose rocks at the foot of the cliffs are nested below the
  // field group. Use their world-space clearance volumes, which do not
  // disappear when a boulder moves behind the camera or changes detail.
  const project = rockShade(g, pixels, n, step, area)
  function shadeRocks(rocks, dir) {
    if (!rocks) return
    for (const rock of rocks) {
      if (rock.height <= 0.05) continue
      const pad = 2 * rock.radius + (dir.y > 0.015 ? 24 : 0) + 1
      const u = rock.x - area.x,
        v = rock.z - area.y
      if (u < -pad || v < -pad || u > n * step + pad || v > n * step + pad)
        continue
      project(rock, dir)
    }
  }
  // The coarse skyline covers the long shadow, but its four-metre
  // sampling loses the sharp contact with individual sandstone shelves.
  function shadeRims(peaks) {
    if (!peaks) return
    for (const { rim, x0, z0, width, height } of peaks) {
      if (
        !rim ||
        x0 * 4 > area.x + n * step + 4 ||
        (x0 + width) * 4 < area.x - 4 ||
        z0 * 4 > area.y + n * step + 4 ||
        (z0 + height) * 4 < area.y - 4
      )
        continue
      for (let k = 2; k < rim.length; k += 2) {
        const x = rim[k - 2] - area.x,
          z = rim[k - 1] - area.y
        const dx = rim[k] - rim[k - 2],
          dz = rim[k + 1] - rim[k - 1]
        if (
          Math.max(x, x + dx) < -3 ||
          Math.min(x, x + dx) > n * step + 3 ||
          Math.max(z, z + dz) < -3 ||
          Math.min(z, z + dz) > n * step + 3
        )
          continue
        stamp(
          x / step,
          z / step,
          2.8 / step,
          0,
          dx / step,
          dz / step,
          206,
          0,
          0,
        )
      }
    }
  }
  // Use the same light direction and low-sun limit as the trunk. The
  // narrow curved strokes share the existing atlas, with no shadow camera.
  function shadeFronds(paths, dir, length) {
    const inv = 1 / step
    for (let i = 0; i < paths.length; i += 9) {
      const root = Math.min(43, paths[i + 1] * length)
      const x = (paths[i] - area.x - dir.x * root) * inv
      const z = (paths[i + 2] - area.y - dir.z * root) * inv
      const bend = Math.min(43, paths[i + 4] * length)
      const u = (paths[i + 3] - area.x - dir.x * bend) * inv
      const v = (paths[i + 5] - area.y - dir.z * bend) * inv
      const tip = Math.min(43, paths[i + 7] * length)
      const endX = (paths[i + 6] - area.x - dir.x * tip) * inv
      const endZ = (paths[i + 8] - area.y - dir.z * tip) * inv
      stamp(x, z, 1.56, 0.22, u - x, v - z, 209, 1, 0.15)
      stamp(u, v, 1.78, -0.89, endX - u, endZ - v, 178, 1, 0.53)
    }
  }
  // Ground each site even when a phone has no dynamic shadow map. Project
  // sparse volumes along the sun into the same two channels as the shrubs.
  // Skip distant clusters before looking at individual posts and trees.
  function shadeSites(dir) {
    if (!g.worldProps) return
    const length = 1 / Math.max(0.16, dir.y)
    const left = area.x - 44,
      right = area.x + n * step + 44
    const near = area.y - 44,
      far = area.y + n * step + 44
    for (const cluster of g.worldProps.children)
      for (const site of cluster.children) {
        const shapes = site.userData.sunShapes
        if (!shapes?.length) continue
        const { center, radius } = site.userData.landmarkBounds
        if (
          center.x + radius < left ||
          center.z + radius < near ||
          center.x - radius > right ||
          center.z - radius > far
        )
          continue
        // Solid towers cast a dark core with a narrow, filtered edge.
        // Keep vegetation and other open structures softly feathered.
        const solid = site.userData.solidShadow
        const fronds = site.userData.sunFronds
        if (fronds && dir.y > 0.015 && !g.rig.sun.castShadow)
          shadeFronds(fronds, dir, length)
        for (const [u, v, r, height, base, weight, top] of shapes) {
          const x = (u - area.x) / step,
            z = (v - area.y) / step
          if (solid && base < 0.05)
            stamp(x, z, r / step + 3.1, 0, 0, 0, 168 * weight, 0, 0, 2.55)
          else if (base < 0.05)
            stamp(x, z, 0.85 + (1.67 * r) / step, 0, 0, 0, 232 * weight, 0)
          else if (base < 5)
            stamp(x, z, (r + 0.42 * base) / step, 0, 0, 0, 112 * weight, 0)
          if (dir.y <= 0.015) continue
          const rise = Math.min(43, height * length) / step,
            start = Math.min(43, base * length) / step
          const scale = 1 / step
          stamp(
            x - dir.x * start,
            z - dir.z * start,
            0.54 + scale * r,
            scale * (top - r) + Math.min(2, rise * 0.031),
            -dir.x * (rise - start),
            -dir.z * (rise - start),
            255 * weight,
            1,
            solid ? 0.16 : 0.45,
            solid ? 3.8 : 1,
          )
        }
      }
  }
  return () => {
    const p = g.renderPos,
      dir = g.sunDir,
      time = g.terrain.surface.time
    const a = Math.atan2(dir.x, dir.z)
    area.w =
      Math.max(0, Math.min(1, (dir.y - 0.015) * 10)) *
      (g.rig.sun.castShadow ? 0.23 : 0.9)
    if (
      lastRegion === g.settings.region &&
      lastRocks === g.terrain.chaseRocks &&
      Math.abs(p.x - cx) < 5 &&
      Math.abs(p.z - cz) < 5 &&
      Math.abs(a - az) < 0.05 &&
      Math.abs(dir.y - el) < 0.024 &&
      time >= lastTime &&
      time - lastTime < 0.8
    )
      return
    lastRegion = g.settings.region
    lastRocks = g.terrain.chaseRocks
    lastTime = time
    cx = Math.round(p.x / step) * step
    cz = Math.round(p.z / step) * step
    az = a
    el = dir.y
    area.x = cx - (n * step) / 2
    area.y = cz - (n * step) / 2
    pixels.fill(0)
    group(g.scatter.group, dir)
    group(field, dir)
    shadeRocks(lastRocks, dir)
    shadeRims(g.terrain.peaks)
    shadeSites(dir)
    map.needsUpdate = true
  }
}
