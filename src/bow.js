// The wheel temporarily holds up a crescent of loose grains. This layer
// follows the visible hub between fixed simulation steps. It changes the
// existing displacement texture, adding no new mesh, material or sampler.
// Keep the bed beneath it intact. The swept tyre leaves a lower, settling
// shoulder there once the wheel releases the grains.
const clamp = (x) => Math.max(0, Math.min(1, x))
const ease = (x) => x * x * (3 - 2 * x)
const byteHeight = 0.12 / 127
const wrap = (i, n) => i - Math.floor(i / n) * n
export const elevation = Float32Array.from({ length: 256 }, (_, i) => {
  const h = (i - 128) * byteHeight
  return h + Math.max(0, h - 0.074) * 2
})
export function encodeHeight(h) {
  const y = h - Math.max(0, h - 0.074) * (2 / 3)
  return Math.max(3, Math.min(255, 128 + Math.round(y / byteHeight)))
}
export function bowWave(cells, data, n, scale, slopes) {
  // Undo only the cells that actually moved, in reverse wheel order.
  // Restoring each height also restores the four neighbouring slopes.
  const capacity = 4 * (Math.ceil(scale * 1.7) + 8) ** 2
  const changed = new Uint32Array(capacity),
    saved = new Uint32Array(capacity)
  let length = 0
  function release() {
    const count = length
    while (length > 0) {
      length--
      const k = changed[length]
      cells[k] = saved[length]
      slopes(k)
    }
    return count > 0
  }
  function lift(x, z, fx, fz, side, amount, depth, phase, bike, ridge) {
    const broad = bike ? 0.72 : 1
    const sx = fz * side,
      sz = -fx * side
    const out = (bike ? 0.109 : 0.18) + 0.075 * amount
    const ax = x + sx * out,
      az = z + sz * out
    const xmin = Math.floor((ax - 0.715) * scale),
      xmax = Math.ceil((ax + 0.715) * scale)
    const zmin = Math.floor((az - 0.715) * scale),
      zmax = Math.ceil((az + 0.715) * scale)
    const height = Math.min(
      0.201,
      broad * (ridge ?? (0.045 + depth * 1.43) * amount),
    )
    const reach = 0.32 + amount * 0.248
    // A loaded edge has a steep, compact inner face against the rubber.
    // The outer toe runs further as the sand falls back towards its repose
    // angle. The curved lip tears into little ridges as the tyre turns.
    const beat = Math.sin(phase * 9) * 0.017
    for (let j = zmin - 1; j <= zmax + 1; j++) {
      const row = wrap(j, n) * n
      const dz = (j + 0.5) / scale - az
      const start = (xmin - 0.5) / scale - ax
      let u = start * fx + dz * fz,
        v = start * sx + dz * sz
      for (
        let i = xmin - 1;
        i <= xmax + 1;
        i++, u += fx / scale, v += sx / scale
      ) {
        if (Math.abs(u) > reach) continue
        const s = u / reach
        const d = v + 0.084 * s * s - beat * s
        const q = d < 0 ? -d / (0.129 * broad) : d / (0.17 + 0.171 * amount)
        if (q > 1) continue
        const profile = ease(1 - q) * ease(1 - s * s)
        const rock = (Math.imul(i, 6019) ^ Math.imul(j, 92177)) | 0
        const grain = (Math.imul(rock ^ (rock >>> 11), 1597334677) >>> 24) / 255
        const h = height * profile * (0.86 + 0.28 * grain)
        const k = row + wrap(i, n)
        const b = k * 4
        const old = elevation[data[b]]
        if (h < 0.002 || h < old) continue
        // Don't replace the entire dark channel with a bright strip as
        // the bow crosses it. Blend through the rim over its own width.
        const f = clamp(profile * 2.6)
        changed[length] = k
        saved[length++] = cells[k]
        data[b] = encodeHeight(old + (h - old) * f)
        data[b + 1] *= 1 - f
        slopes(k)
      }
    }
  }
  function draw(g) {
    const s = g.vehicle.soil
    if (!s || g.choosing || g.highlights?.active) return false
    const bike = g.settings.vehicle.body === 'moto'
    const heading = g.forward
    const norm = 1 / Math.max(0.01, Math.hypot(heading.x, heading.z))
    const hx = heading.x * norm,
      hz = heading.z * norm
    for (let i = 0; i < 4; i += bike ? 2 : 1) {
      const w = g.visualContacts[i],
        p = s.wheels[i]
      if (!w.contact || p.cut < 0.009) continue
      const plough =
        clamp(((p.brakeSlip || 0) - 0.18) * 1.22) *
        clamp(Math.abs(p.forward || 0) * 0.24)
      if (p.bank < 0.042 && plough < 0.12 && !(p.ridge > 0.017)) continue
      const sn = Math.sin(w.steer),
        cs = Math.cos(w.steer)
      const fx = hx * cs + hz * sn,
        fz = hz * cs - hx * sn
      // The wall stays beside the tyre while its last grains drain away.
      const broad =
        p.ridge === undefined
          ? (0.12 + 0.88 * p.bank) * clamp(Math.abs(p.side) / 2)
          : clamp(p.ridge / 0.17)
      // The lip rotates toward the nose of a locked wheel. Blend a single
      // displaced volume across both directions to stay inside the pool.
      const nose = 0.69 * plough
      const total = Math.hypot(broad, nose)
      const amount = clamp(total * clamp(p.press))
      if (amount < 0.086) continue
      const side = p.face || Math.sign(p.shear) || 1
      const cos = broad / total,
        sin = (side * Math.sign(p.forward || 1) * nose) / total
      lift(
        w.contactX,
        w.contactZ,
        fx * cos - fz * sin,
        fz * cos + fx * sin,
        side,
        amount,
        p.cut,
        w.spin,
        bike,
        p.ridge === undefined
          ? undefined
          : Math.hypot(p.ridge, 0.117 * plough * clamp(p.press)),
      )
    }
    return length > 0
  }
  return { release, draw }
}
