// Bound the visible part of a rock by four pairs of parallel planes.
// A diagonal span uses x ± z, so convert back to texels for the feather.
// Both masks share the sand atlas. No geometry draws or depth targets.
class Footprint {
  clear() {
    this.left = this.top = this.lowSum = this.lowDiff = Infinity
    this.right = this.bottom = this.highSum = this.highDiff = -Infinity
  }
  include(x, z) {
    this.left = Math.min(this.left, x)
    this.right = Math.max(this.right, x)
    this.top = Math.min(this.top, z)
    this.bottom = Math.max(this.bottom, z)
    this.lowSum = Math.min(this.lowSum, x + z)
    this.highSum = Math.max(this.highSum, x + z)
    this.lowDiff = Math.min(this.lowDiff, x - z)
    this.highDiff = Math.max(this.highDiff, x - z)
  }
  paint(pixels, n, channel, edge, spread, gain) {
    const x0 = Math.max(0, Math.floor(this.left - spread)),
      x1 = Math.min(n - 1, Math.ceil(this.right + spread)),
      z0 = Math.max(0, Math.floor(this.top - spread)),
      z1 = Math.min(n - 1, Math.ceil(this.bottom + spread))
    const inv = 1 / (spread + edge)
    const feather = Math.SQRT2 * spread,
      core = Math.SQRT2 * edge
    for (let j = z0; j <= z1; j++) {
      const z = j + 0.5
      const l = Math.max(this.lowSum - z, this.lowDiff + z)
      const r = Math.min(this.highSum - z, this.highDiff + z)
      const side = Math.max(this.top - z, z - this.bottom)
      if (side >= spread) continue
      // Clip each row at the diagonal planes. Across the interior the
      // coverage is constant, only the feather needs per-pixel distances.
      const start = Math.max(x0, Math.floor(l - feather))
      const end = Math.min(x1, Math.ceil(r + feather))
      const solid = Math.max(
        start,
        Math.ceil(Math.max(this.left + edge, l + core) - 0.5),
      )
      const last = Math.min(
        end,
        Math.floor(Math.min(this.right - edge, r - core) - 0.5),
      )
      const level = Math.min(1, (spread - side) * inv)
      const value = gain * level * level * (3 - 2 * level)
      let i = start
      while (i <= end) {
        let k = (j * n + i) * 4 + channel
        if (i === solid && solid <= last) {
          for (; i <= last; i++, k += 4) pixels[k] = Math.max(pixels[k], value)
          continue
        }
        const x = i++ + 0.5
        const d = Math.max(
          side,
          this.left - x,
          x - this.right,
          Math.SQRT1_2 * Math.max(l - x, x - r),
        )
        if (d >= spread) continue
        const t = Math.min(1, (spread - d) * inv)
        pixels[k] = Math.max(pixels[k], gain * t * t * (3 - 2 * t))
      }
    }
  }
}

// Project the low-detail shell onto the local dune tangent. Sample that
// tangent once on first approach, even if the camera is looking away.
// A low sun can graze the slope, so cap the projection in metres.
export function rockShade(g, pixels, n, step, area) {
  const base = new Footprint(),
    cast = new Footprint()
  return (rock, dir, distant = 0) => {
    const { shell, matrix, floor, radius } = rock
    const m = matrix.elements
    const x = m[12],
      z = m[14]
    if (rock.slopeX === undefined) {
      const r = Math.max(0.6, radius * 0.68)
      rock.slopeX = (g.groundAt(x + r, z) - g.groundAt(x - r, z)) / (2 * r)
      rock.slopeZ = (g.groundAt(x, z + r) - g.groundAt(x, z - r)) / (2 * r)
    }
    const sx = rock.slopeX,
      sz = rock.slopeZ
    const lit = dir.y > 0.015
    const inv = 1 / Math.max(0.16, dir.y - sx * dir.x - sz * dir.z)
    base.clear()
    cast.clear()
    for (let i = 0; i < shell.length; i += 3) {
      const a = shell[i],
        b = shell[i + 1],
        c = shell[i + 2]
      const dx = m[0] * a + m[4] * b + m[8] * c
      const dz = m[2] * a + m[6] * b + m[10] * c
      const h =
        m[1] * a + m[5] * b + m[9] * c + m[13] - floor - dx * sx - dz * sz
      if (h < -radius * 0.24) continue
      const u = (x - area.x + dx) / step,
        v = (z - area.y + dz) / step
      if (!distant) base.include(u, v)
      if (lit) {
        const reach = Math.min(24, Math.max(0, h) * inv) / step
        cast.include(u - dir.x * reach, v - dir.z * reach)
        if (h < radius * 0.38) cast.include(u, v)
      }
    }
    // The coarser relief grid already carries the large contact patch.
    // Extend just the directional part in its ambient channel, with a
    // softer penumbra and no additional darkening of the stone itself.
    if (distant) {
      if (lit) cast.paint(pixels, n, 1, 0.32, 1.1, 213 * distant)
      return
    }
    const size = Math.min(3, (radius * 0.19) / step)
    base.paint(pixels, n, 0, 1.2 + size * 0.53, 1.65 + size, 198)
    if (lit) cast.paint(pixels, n, 1, 1.1 + size, 0.9 + size, 182)
  }
}

// Beyond the small contact atlas, leave a softer imprint in the terrain's
// existing ambient channel. Reuse the changing sun and terrain updates.
// Max blending keeps overlapping shelves from turning the sand black.
export function stoneCover(terrain, data, n, step, area, eye, project, sun) {
  const rocks = terrain.chaseRocks
  if (!rocks) return
  function cover(x, z, radius, strength, cliff = false) {
    const d2 = (x - eye.x) ** 2 + (z - eye.z) ** 2
    const limit = cliff ? 448 * 448 : 160 * 160
    if (d2 >= limit) return
    const u = (x - area.x) / step - 0.5,
      v = (z - area.y) / step - 0.5
    const r = radius / step,
      inv = 1 / (r * r)
    const end = Math.min(n - 1, Math.floor(u + r)),
      bottom = Math.min(n - 1, Math.floor(v + r))
    const far = Math.min(
      1,
      (limit - d2) / (limit - (cliff ? 291 * 291 : 110 * 110)),
    )
    const gain = strength * far
    for (let j = Math.max(0, Math.ceil(v - r)); j <= bottom; j++)
      for (let i = Math.max(0, Math.ceil(u - r)); i <= end; i++) {
        const t = 1 - ((i - u) ** 2 + (j - v) ** 2) * inv
        if (t <= 0) continue
        const k = (j * n + i) * 4 + 1
        data[k] = Math.max(data[k], gain * t * t * (3 - 2 * t))
      }
  }
  for (const r of rocks) {
    if (r.radius < 1.25 || r.height < 0.7) continue
    cover(r.x, r.z, 2.6 + 1.26 * r.radius, 240 * Math.min(1, r.radius * 0.32))
    if (!project || !r.shell || r.radius < 1.9 || sun.y < 0.02) continue
    // The fine stamp ends 48 m from the car. Fade out before the
    // boulder disappears on the lowest drawing tier.
    const d2 = (r.x - eye.x) ** 2 + (r.z - eye.z) ** 2
    if (d2 <= 34 * 34 || d2 >= 158 * 158) continue
    const fade = Math.min(
      1,
      (d2 - 34 * 34) / (52 * 52 - 34 * 34),
      (158 * 158 - d2) / (158 * 158 - 107 * 107),
      (sun.y - 0.02) / 0.14,
    )
    project(r, sun, fade)
  }
  if (terrain.peaks)
    for (const { rim } of terrain.peaks)
      if (rim)
        for (let k = 2; k < rim.length; k += 2)
          cover(rim[k], rim[k + 1], 7.2, 222, true)
}
