import { rockShade, stoneCover } from './rock-shade.js'
import { addPeaks, ambient } from './relief.js'
import {
  Color,
  DataTexture,
  LinearFilter,
  RGBAFormat,
  Vector4,
} from 'three/webgpu'
const clamp = (t) => Math.max(0, Math.min(1, t))
const ease = (t) => t * t * (3 - 2 * t)
const blue = new Color(0xb6d1ed)
const reflected = new Color(0xe7b788)
const sunlit = new Color(0xffd2a0)
const air = new Color(0xe1ccbc)
const dayDust = new Color(0xd0ad96)
const zenith = new Color(0x84b8e7)
const moon = new Color(0xc1d7ff)
const starlight = new Color(0x90b2e7)
const midnight = new Color(0x3c5377)
const cool = new Color(0xabbfdb)

// Both backends start with the same calibrated key, sky fill and bounce.
// The engine copies the time-of-day colours on every update, before this pass.
export function balance(rig, t, sun) {
  if (rig.sun.shadow) rig.sun.shadow.radius = 1.45 + 1.7 * clamp(1 - sun.y * 2)
  const day = 1 - t.night,
    haze = clamp(t.haze)
  const low = day * (1 - ease(clamp((sun.y - 0.075) / 0.46)))
  const dusk = day * (1 - ease(clamp((sun.y + 0.085) / 0.18)))
  rig.sun.color.lerp(sunlit, 0.38 * low)
  rig.sun.intensity *= (1 + 0.044 * day + 0.015 * low) * (1 - 0.8 * dusk)
  rig.hemi.color.lerp(blue, 0.48 * day).lerp(cool, 0.4 * dusk)
  rig.hemi.groundColor.lerp(reflected, 0.43 * day)
  rig.hemi.intensity *= 1 + 0.18 * day + 0.43 * low + 0.42 * dusk
  // Clear desert daylight keeps deeper blue in the distant sky. Keep
  // enough ochre in the haze to separate the sun-facing dunes.
  const noon = day * ease(clamp((sun.y - 0.21) / 0.53))
  rig.fog.color.lerp(dayDust, 0.65 * noon)
  rig.hemi.color.lerp(zenith, 0.28 * noon)
  rig.sun.intensity *= 1 + 0.09 * noon
  rig.fog.near = Math.max(rig.fog.near, rig.fog.far * (0.33 - 0.14 * haze))
  rig.fog.color.lerp(air, 0.27 * low).lerp(cool, 0.26 * dusk)
  rig.fog.color.multiplyScalar(1 - 0.24 * low - 0.09 * day - 0.26 * noon)
  const lunar = ease(clamp((t.night - 0.43) / 0.52))
  if (lunar > 0) {
    // The clock moves the key to the rising moon after twilight.
    // Recover cool bounce on the shaded side without bleaching the lamps.
    rig.sun.color.lerp(moon, 0.89 * lunar)
    rig.sun.intensity *= 1 + 0.97 * lunar
    rig.hemi.color.lerp(starlight, 0.67 * lunar)
    rig.hemi.groundColor.lerp(cool, 0.29 * lunar)
    rig.hemi.intensity *= 1 + 0.62 * lunar
    rig.fog.color.lerp(midnight, 0.58 * lunar)
  }
  rig.sky?.material.uniforms.uDistantFog?.value.copy(rig.fog.color)
  rig.ridges?.uniforms?.uFog?.value.copy(rig.fog.color)
  rig.renderer.toneMappingExposure =
    0.895 + 0.13 * low + 0.15 * dusk + 0.23 * lunar
  rig.scene.environmentIntensity =
    (0.2 + 0.09 * low) * (1 - 0.91 * t.night + 0.114 * lunar)
  if (rig.scene.environmentRotation)
    rig.scene.environmentRotation.y = Math.atan2(sun.x, sun.z) - 1.1
}

function shade(height, cast, daylight, end, side, n) {
  const d = cast - height
  return height < -900 || d <= 0.18
    ? 0
    : Math.round(
        255 *
          daylight *
          ease(clamp((d - 0.18) / 1.48)) *
          ease(clamp(Math.min(end, side, n - 1 - side) / 24)),
      )
}

// Project the skyline of each row into the next row, interpolating along the
// transverse axis. One pass, even at sunrise. Missing tiles cannot cast.
export function skyline(h, out, sun, n, step, rows, ceiling, dirty) {
  const across = Math.abs(sun.x) > Math.abs(sun.z)
  const major = across ? sun.x : sun.z,
    minor = across ? sun.z : sun.x
  const daylight =
    ease(clamp((sun.y + 0.01) / 0.12)) *
    (1 - 0.41 * ease(clamp((sun.y - 0.6) / 0.34)))
  if (daylight === 0 || !major) {
    out.fill(0)
    ceiling?.fill(-9999)
    return 0
  }
  const start = major > 0 ? n - 1 : 0,
    sign = major > 0 ? -1 : 1
  const slope = (sun.y * step) / Math.abs(major)
  const t = minor / Math.abs(major),
    shift = t < 0 ? -1 : 1,
    weight = Math.abs(t)
  const stride = across ? n : 1
  const edge = shift < 0 ? 0 : n - 1
  if (dirty && ceiling) {
    // A changed height influences only the two down-sun neighbours.
    // Recover the incoming ray from the previous row of the existing
    // dust ceiling. Stop when an intervening ridge blocks the change.
    const majorStep = across ? sign : sign * n
    const span = n / 8
    let lo = n,
      hi = -1,
      work = 0
    let strip = -1,
      left,
      right
    for (let i = start; i >= 0 && i < n; i += sign) {
      const index = Math.floor(i / span)
      if (strip !== index) {
        strip = index
        left = n
        right = -1
        for (let j = 0; j < 8; j++) {
          if (!dirty[across ? j * 8 + index : index * 8 + j]) continue
          left = Math.min(left, j * span)
          right = (j + 1) * span - 1
        }
      }
      const first = Math.min(lo, left),
        last = Math.max(hi, right)
      if (last < first) continue
      const end = Math.min(i, n - 1 - i)
      let k = (across ? i : i * n) + first * stride
      lo = left
      hi = right
      work += last - first + 1
      for (let j = first; j <= last; j++, k += stride) {
        const prev = k - majorStep
        const next = prev + shift * stride
        const a = i === start ? -9999 : Math.max(h[prev], ceiling[prev])
        const b =
          i === start || j === edge ? a : Math.max(h[next], ceiling[next])
        const cast =
          (a < -900 || b < -900 ? Math.max(a, b) : a + (b - a) * weight) - slope
        const old = ceiling[k]
        ceiling[k] = cast
        out[k] = shade(h[k], cast, daylight, end, j, n)
        if (old !== ceiling[k] && Math.max(old, ceiling[k]) > h[k]) {
          lo = Math.min(lo, j)
          hi = Math.max(hi, j)
        }
      }
      if (shift > 0) lo = Math.max(0, lo - 1)
      else hi = Math.min(n - 1, hi + 1)
    }
    return work
  }
  let prev = (rows?.[0] || new Float32Array(n)).fill(-9999),
    next = rows?.[1] || new Float32Array(n)
  for (let i = start; i >= 0 && i < n; i += sign) {
    const end = Math.min(i, n - 1 - i)
    let k = across ? i : i * n
    for (let j = 0; j < n; j++, k += stride) {
      const height = h[k],
        a = prev[j],
        b = j === edge ? a : prev[j + shift]
      const cast =
        (a < -900 || b < -900 ? Math.max(a, b) : a + (b - a) * weight) - slope
      // Small local variations belong to the normal map. Give high ridges
      // a soft penumbra and fade the edge of the moving height atlas.
      if (ceiling) ceiling[k] = cast
      out[k] = shade(height, cast, daylight, end, j, n)
      next[j] = Math.max(height, cast)
    }
    const temp = prev
    prev = next
    next = temp
  }
  return n * n
}
const tile = 128,
  subdivisions = 32,
  step = tile / subdivisions,
  n = 8 * subdivisions
// Move rows in place in the safe direction. Only newly exposed tiles
// need their heights and sand channels sampled when the car crosses 128 m.
function slide(a, width, dx, dz, fill) {
  const start = dz < 0 ? width - 1 : 0
  const step = dz < 0 ? -1 : 1
  for (let z = start; z >= 0 && z < width; z += step) {
    const row = z * width,
      from = (z + dz) * width
    if (z + dz < 0 || z + dz >= width) a.fill(fill, row, row + width)
    else {
      a.copyWithin(
        row + Math.max(-dx, 0),
        from + Math.max(dx, 0),
        from + width + Math.min(dx, 0),
      )
      if (dx < 0) a.fill(fill, row, row - dx)
      if (dx > 0) a.fill(fill, row + width - dx, row + width)
    }
  }
}
export function terrainShade(g, mobile = false) {
  const terrain = g.terrain,
    u = terrain.sand
  const ceiling = g.wakeLight ? new Float32Array(n * n) : null
  const depth = new Float32Array(n * n),
    mask = new Uint8Array(n * n)
  // The visible ring extends well beyond this atlas. Re-sample only tiles
  // that changed in this window. The moving sun needs only the red channel.
  const rows = [new Float32Array(n), new Float32Array(n)]
  const heights = new Float32Array(n * n)
  const ids = new Float64Array(64),
    next = new Float64Array(64)
  const dirty = new Uint8Array(64)
  const exposure = new Uint8Array(n * n)
  // Co-pack the two channels of material data with the existing shadow
  // lookup. Bits of fine iron-rich sand identify the loose driving line.
  const surface = new Uint8Array(n * n * 4)
  const cells = new Uint32Array(surface.buffer)
  const map = new DataTexture(surface, n, n, RGBAFormat)
  map.magFilter = map.minFilter = LinearFilter
  map.needsUpdate = true
  const window = new Vector4(0, 0, 1 / (n * step), 0)
  const project = rockShade(g, surface, n, step, window)
  u.uReliefMap = { value: map }
  u.uReliefArea = { value: window }
  let lastX,
    lastZ,
    lastDir,
    lastCourse,
    lastPeaks,
    lastRing,
    lastRegion,
    revision,
    frameRevision,
    lastCount = -1,
    lastTime = -1
  return (sun, pos, haze) => {
    const x0 = Math.round(pos.x / tile) - 4,
      z0 = Math.round(pos.z / tile) - 4
    const clock = terrain.surface.time
    const reset =
      lastX === undefined ||
      lastCourse !== g.lap?.course ||
      lastPeaks !== terrain.peaks ||
      lastRegion !== g.settings.region
    const dx = x0 - lastX,
      dz = z0 - lastZ
    const move = reset || dx !== 0 || dz !== 0
    const turn = !lastDir || sun.distanceToSquared(lastDir) > 0.000028
    const changed =
      turn ||
      terrain.revision !== revision ||
      terrain.pending.length !== lastCount ||
      terrain.distant?.version !== lastRing
    // Do not stack the skyline sweep and texture upload on top of a
    // terrain upload when streaming. Wait for a quiet frame, with a hard
    // limit for sustained motion. Sun changes and recentring still win.
    const built = frameRevision !== terrain.revision
    frameRevision = terrain.revision
    window.w = 1 - 0.64 * clamp(haze)
    if (
      !move &&
      (!changed ||
        (clock >= lastTime &&
          ((mobile && !turn && clock - lastTime < (built ? 0.45 : 0.28)) ||
            (clock - lastTime < 0.21 &&
              (terrain.pending.length || terrain.distant?.loading)))))
    )
      return
    lastTime = clock
    lastCount = terrain.pending.length
    lastRing = terrain.distant?.version
    lastPeaks = terrain.peaks
    lastX = x0
    lastZ = z0
    revision = terrain.revision
    lastCourse = g.lap?.course
    lastRegion = g.settings.region
    window.x = x0 * tile - step * 0.5
    window.y = z0 * tile - step * 0.5
    if (reset || Math.abs(dx) >= 8 || Math.abs(dz) >= 8) {
      ids.fill(0)
      heights.fill(-9999)
      surface.fill(0)
    } else if (move) {
      slide(ids, 8, dx, dz, 0)
      slide(heights, n, dx * subdivisions, dz * subdivisions, -9999)
      slide(cells, n, dx * subdivisions, dz * subdivisions, 0)
    }
    let update = move
    next.fill(0)
    const sampleTile = (a, cx, cz, start = 0, across, id = -1, fines) => {
      if (cx < x0 || cx >= x0 + 8 || cz < z0 || cz >= z0 + 8) return
      const index = cx - x0 + (cz - z0) * 8
      // Close terrain owns an overlapping atlas cell. Sampling its far
      // replacement first forces two resamples of an unchanged tile.
      if (id === -1 && next[index]) return
      next[index] = id
      if (id === ids[index]) return
      update = true
      // Heightfield vertices, followed by eight rows that form LOD skirts.
      const stride = across || Math.round(Math.sqrt(a.length / 3 + 16)) - 4
      const res = (stride - 1) / subdivisions
      const offset = (cx - x0) * subdivisions + (cz - z0) * subdivisions * n
      // Both driving resolutions land exactly on the 4 m light grid.
      // Only the two distant resolutions need bilinear interpolation.
      if (Number.isInteger(res)) {
        for (let j = 0; j < subdivisions; j++) {
          let k = j * res
          let cell = offset + j * n
          for (let i = 0; i < subdivisions; i++, cell++, k += res * stride) {
            heights[cell] = a[start + k * 3 + 1]
            surface[cell * 4 + 2] = fines ? fines[2 * k] : 0
            surface[cell * 4 + 3] = fines ? Math.max(1, fines[2 * k + 1]) : 0
          }
        }
        return
      }
      for (let i = 0; i < subdivisions; i++) {
        const x = i * res,
          dx = x % 1
        for (let j = 0; j < subdivisions; j++) {
          const z = j * res,
            dz = z % 1,
            k = start + (Math.floor(x) * stride + Math.floor(z)) * 3 + 1
          const cell = offset + i + j * n
          const sample = 2 * ((k - start - 1) / 3)
          // A zero alpha also marks a tile outside this near-field atlas.
          if (fines) {
            const next = sample + stride * 2
            for (let c = 0; c < 2; c++) {
              const lo =
                fines[sample + c] * (1 - dz) + fines[sample + c + 2] * dz
              const hi = fines[next + c] * (1 - dz) + fines[next + c + 2] * dz
              surface[cell * 4 + 2 + c] = Math.max(
                c,
                Math.round(lo * (1 - dx) + hi * dx),
              )
            }
          } else surface[cell * 4 + 2] = surface[cell * 4 + 3] = 0
          heights[cell] =
            (a[k] * (1 - dz) + a[k + 3] * dz) * (1 - dx) +
            (a[k + stride * 3] * (1 - dz) + a[k + stride * 3 + 3] * dz) * dx
        }
      }
    }
    for (const { mesh, cx, cz, revision } of terrain.chunks.values()) {
      if (mesh)
        sampleTile(
          mesh.geometry.attributes.position.array,
          cx,
          cz,
          0,
          0,
          revision || mesh.id + 1,
          mesh.geometry.attributes.color?.array.fines,
        )
    }
    terrain.distant?.sample(sampleTile)
    for (let i = 0; i < 64; i++)
      if (ids[i] && !next[i]) {
        update = true
        const offset = (i % 8) * subdivisions + (i >> 3) * n * subdivisions
        for (let z = 0; z < subdivisions; z++) {
          heights.fill(-9999, offset + z * n, offset + z * n + subdivisions)
          surface.fill(
            0,
            4 * (offset + z * n),
            4 * (offset + z * n + subdivisions),
          )
        }
      }
    if (!update && !turn) return
    let pieces = 0
    if (update) {
      for (let i = 0; i < 64; i++) {
        dirty[i] = +(next[i] !== ids[i])
        pieces += dirty[i]
      }
      ids.set(next)
      depth.set(heights)
      addPeaks(depth, n, x0 * subdivisions, z0 * subdivisions, terrain.peaks)
    }
    // Keep the same 0.3 degree light threshold between full sweeps.
    // Reset, sun changes and recentring always refresh the entire atlas.
    const local = mobile && ceiling && !move && !turn && pieces <= 12
    if (!lastDir) lastDir = sun.clone()
    else if (!local) lastDir.copy(sun)
    skyline(depth, mask, lastDir, n, step, rows, ceiling, local ? dirty : null)
    g.wakeLight?.bind(ceiling, n, step, window)
    if (update) {
      // Ambient occlusion follows world heights, except for the soft fade at
      // the atlas rim. On a one-tile crossing reuse the interior and rebuild
      // both the old and new rims along with any streamed tiles. Sun shadows
      // still get the full directional sweep above.
      const carry =
        mobile && !reset && Math.abs(dx) + Math.abs(dz) === 1 && pieces <= 12
      if (carry) {
        slide(exposure, n, dx * subdivisions, dz * subdivisions, 0)
        // The four outer samples lack neighbours and are never written by
        // ambient(). Clear the old interior that now lies in this margin.
        if (dz) {
          const start = dz > 0 ? 0 : n * (n - 4)
          exposure.fill(0, start, start + 4 * n)
        } else {
          for (
            let start = dx > 0 ? 0 : n - 4;
            start < exposure.length;
            start += n
          )
            exposure.fill(0, start, start + 4)
        }
        for (let i = 0; i < 64; i++) {
          const axis = dx ? i % 8 : i >> 3
          const previous = axis + (dx || dz)
          if (axis === 0 || axis === 7 || previous === 0 || previous === 7)
            dirty[i] = 1
        }
      }
      ambient(
        depth,
        exposure,
        n,
        (move && !carry) || pieces > 27 ? null : dirty,
      )
    }
    for (let i = 0; i < mask.length; i++) {
      surface[i * 4] = mask[i]
      surface[i * 4 + 1] = exposure[i]
    }
    stoneCover(terrain, surface, n, step, window, pos, project, lastDir)
    if (update) {
      g.minimap?.bind(depth, n, step, window)
    }
    g.glass?.bind(depth, n, step, window, mask)
    map.needsUpdate = true
  }
}
