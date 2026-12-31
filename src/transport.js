import { slumps } from './slump.js'
// Loose sand moves in three stages. The contact sinks, grains roll up
// the sides of the groove and the steepest banks gradually collapse.
// The same quarter-metre cell heights inform the suspension and mesh.
const clamp = (v) => Math.max(0, Math.min(1, v))
const ease = (v) => v * v * (3 - 2 * v)

// Time-quantised, not frame-counted. One table serves all recent grains,
// even when several thousand small patches are still shedding sand.
const curve = Float32Array.from({ length: 121 * 3 }, (_, k) => {
  const t = Math.floor(k / 3) / 60
  switch (k % 3) {
    case 0:
      return Math.exp(-t * 2.7)
    case 1:
      return 1 - Math.exp(-t * 24)
    default:
      return Math.exp(-Math.max(0, t - 0.135) * 2.45)
  }
})
export function bedPhysics(bed) {
  const avalanche = (bed.avalanche = slumps(bed))
  const active = [],
    spare = [],
    runout = []
  // The caller already found the active event while checking the peak.
  function animate(cell, i, j, start, peak, target, state) {
    if (!state || state.cell !== cell) {
      // Reserve space for runout even on an initial tyre impression.
      state = spare.pop() || {
        i: 0,
        j: 0,
        cell: null,
        start: 0,
        peak: 0,
        target: 0,
        loose: 0,
        mayShed: false,
        tx: 0,
        tz: 0,
      }
      cell.motion = active.length
      active.push(state)
    }
    state.i = i
    state.j = j
    state.cell = cell
    state.start = start
    state.peak = peak
    state.target = target
    state.loose = 0
    state.mayShed = false
    return state
  }
  function retire(index) {
    const event = active[index]
    const last = active.pop()
    if (last !== event) {
      active[index] = last
      last.cell.motion = index
    }
    event.cell.motion = -1
    event.cell = null
    if (spare.length < 2800) spare.push(event)
  }
  const size = bed.uniforms.uContactSize.value,
    radius = (size - 1) / 2
  const clear = bed.clear.bind(bed)
  let step = 0
  const elevate = (i, j, x, z, amount, rate) => {
    const key = (i + 32768) * 65536 + j + 32768
    const existing = bed.marks.get(key)
    if (existing && (existing.depth < 0 || existing.depth >= amount)) return
    const old = existing?.motion >= 0 ? active[existing.motion] : null
    if (old && old.cell === existing && old.peak >= amount) return
    const start = existing?.depth || 0
    const cell = existing || bed.marks.take?.() || {}
    cell.depth = start
    cell.time = bed.time
    cell.packed = 0
    cell.dx = x
    cell.dz = z
    bed.marks.set(key, cell)
    animate(cell, i, j, start, amount, amount * rate, old)
    return true
  }
  // When the heavy outer grains land they leave a small, soft deposit.
  // Use the same height cells and settling loop as the displaced berms.
  // Never bury a compressed channel beneath a second overlapping stamp.
  bed.deposit = (x, z, dx, dz, amount, settled = false) => {
    if (
      !Number.isFinite(x + z + amount) ||
      amount < 0.003 ||
      Math.abs(x - bed.cx) > 19 ||
      Math.abs(z - bed.cz) > 19
    )
      return
    amount = Math.min(0.025, amount)
    const i = Math.round(x * 4),
      j = Math.round(z * 4)
    if (settled) {
      const c = bed.marks.get((i + 32768) * 65536 + j + 32768)
      // No burial of a tread or repeated dispersal of a moving ridge.
      if (c && (c.depth < 0 || c.motion >= 0 || c.depth > 0.033)) return false
      const prev = c?.depth || 0
      return elevate(
        i,
        j,
        dx,
        dz,
        prev + amount,
        (prev + 0.81 * amount) / (prev + amount),
      )
    }
    elevate(i, j, dx, dz, amount, 0.58)
    if (amount > 0.012)
      elevate(
        i + Math.round(dx),
        j + Math.round(dz),
        dx,
        dz,
        amount * 0.47,
        0.39,
      )
  }
  // The texture origin is fixed during a synchronous sweep. Compute it
  // once per stamp or settling step, including after a patch recentre.
  const markChanged = (i, j, cell, cx, cz) => {
    const x = i - cx
    const z = j - cz
    if (x >= 0 && z >= 0 && x < size && z < size)
      bed.changed.add(z * size + x, cell)
  }
  bed.clear = () => {
    while (active.length) retire(active.length - 1)
    step = 0
    clear()
    avalanche.clear()
  }
  // Rasterise each swept footprint once per sweep. Updating a cell several
  // times per axle made depth depend on frame rate and stressed the GC.
  bed.stamp = (p) => {
    const { x, z, ux, uz, travel, depth, soft, half, slide, slip, bike } = p
    const cx = Math.round(bed.cx * 4) - radius,
      cz = Math.round(bed.cz * 4) - radius
    const x0 = x - ux * travel,
      z0 = z - uz * travel
    const halfWidth = half + (bike ? 0.058 : 0.033)
    const bank = clamp(p.bank || 0)
    const lean = p.slope || 0
    // Integrate the groove profile in cross section. Only the loose
    // fraction can rise at the sides. The remainder compacts or escapes
    // in the spray. Steering redistributes it without creating a second
    // full ridge on the unloaded edge.
    const volume = depth * halfWidth * 1.72 * (0.44 + 0.19 * soft + 0.16 * bank)
    const bias = Math.min(
      0.88,
      Math.max(-0.88, slide * (0.72 + 0.09 * bank) + 0.12 * lean),
    )
    const rimWidth = 0.193 + 0.073 * slip
    // The footprint sweeps many quarter-metre cells. Its two banks have
    // different loads, but those loads are constant along the whole sweep.
    const left = Math.max(0, -bias) * bank,
      right = Math.max(0, bias) * bank
    const leftWidth = rimWidth + 0.063 * left,
      rightWidth = rimWidth + 0.063 * right
    const leftRise = Math.min(
        leftWidth * 0.6,
        (volume * 0.5 * (1 - bias)) / leftWidth,
      ),
      rightRise = Math.min(
        rightWidth * 0.6,
        (volume * 0.5 * (1 + bias)) / rightWidth,
      )
    const packing = 0.36 + 0.43 * soft + 0.21 * clamp(depth * 11)
    const base = 0.86 - 0.1 * soft + 0.054 * bank
    const crest = 0.71 - 0.15 * soft - 0.22 * Math.abs(lean)
    const pad = halfWidth * 1.3 + rimWidth * 1.83 + 0.038 * bank
    const firstX = Math.floor((Math.min(x0, x) - pad) * 4)
    const firstZ = Math.floor((Math.min(z0, z) - pad) * 4)
    const lastX = Math.ceil((Math.max(x0, x) + pad) * 4)
    const lastZ = Math.ceil((Math.max(z0, z) + pad) * 4)
    for (let i = firstX; i <= lastX; i++) {
      const a = i * 0.25 - x0
      const along = a * ux,
        across = a * uz
      for (let j = firstZ; j <= lastZ; j++) {
        const b = j * 0.25 - z0
        const s = along + b * uz
        const end = Math.max(0, -s, s - travel)
        if (end > 0.34) continue
        const d = across - b * ux,
          l = Math.abs(d)
        const cut = 1 - ease(clamp((l - halfWidth * 0.42) / (halfWidth * 0.88)))
        const sign = d < 0 ? -1 : 1
        const width = d < 0 ? leftWidth : rightWidth
        const rim = 1 - Math.abs(l - halfWidth * 1.24 - width * 0.52) / width
        if (cut <= 0 && rim <= 0) continue
        const toe = 1 - ease(clamp((end - 0.095) / 0.245))
        const h =
          cut > 0.03
            ? -depth * cut * toe
            : (d < 0 ? leftRise : rightRise) * ease(Math.max(0, rim)) * toe
        if (Math.abs(h) < 0.002) continue
        const key = (i + 32768) * 65536 + j + 32768
        const old = bed.marks.get(key)
        const last = old?.motion >= 0 ? active[old.motion] : null
        if (old && bed.time - old.time < 100) {
          // Never turn a cut into a mound when a different tyre passes
          // beside it. Neighbouring frames must not stack a single berm.
          const former = last?.peak ?? old.depth
          if ((h > 0 && (former < 0 || former >= h)) || (h < 0 && former <= h))
            continue
        }
        const peak = Math.max(-0.115, Math.min(0.114, h))
        const cell = old || bed.marks.take?.() || {}
        const start = h < 0 ? peak : Math.max(0, old?.depth || 0)
        cell.depth = start
        cell.packed = h < 0 ? clamp(packing * cut * toe) : 0
        cell.dx = ux
        cell.dz = uz
        cell.time = bed.time
        bed.marks.set(key, cell)
        // A high loaded bank collapses more on its downhill face. A
        // compressed channel retains the deepest section of the pass.
        const thrust = d < 0 ? left : right
        const target = peak * (h < 0 ? base : crest - 0.08 * thrust)
        const event = animate(cell, i, j, start, peak, target, last)
        event.mayShed = peak > 0.014 && soft > 0.235
        // A sliding tyre casts a crest outwards. As its unsupported
        // face slumps, some of that lost height moves to the next cell.
        // Keep it on the same fixed ticks as contact and suspension.
        if (peak > 0.012 && bank > 0.055) {
          const flank = clamp(thrust * 1.32 + lean * sign * 0.62)
          const released = (peak - target) * flank * 0.32
          if (released > 0.0028) {
            event.loose = released
            event.tx = i + Math.round(uz * sign)
            event.tz = j - Math.round(ux * sign)
          }
        }
        markChanged(i, j, cell, cx, cz)
      }
    }
  }
  return (dt) => {
    step += dt
    if (step < 1 / 40) return
    step = 0
    const cx = Math.round(bed.cx * 4) - radius,
      cz = Math.round(bed.cz * 4) - radius
    const now = bed.time
    runout.length = 0
    for (let i = active.length - 1; i >= 0; i--) {
      const m = active[i],
        c = m.cell
      const tick = Math.max(0, Math.round((now - c.time) * 60))
      // A compressed groove relaxes monotonically. While even its final
      // depth is within the write threshold it cannot change before the
      // first retirement tick. Positive ridges can overshoot and shed.
      if (tick < 16 && m.peak < 0 && Math.abs(c.depth - m.target) < 0.00045)
        continue
      // Once the difference is below the height encoding precision,
      // snap to the settled value and return the slot to the pool.
      const k = Math.min(120, tick) * 3
      const h =
        m.peak < 0
          ? m.target + (m.peak - m.target) * curve[k]
          : m.start * (1 - curve[k + 1]) +
            curve[k + 1] * (m.target + (m.peak - m.target) * curve[k + 2])
      const done =
        tick >= 120 || (tick >= 16 && Math.abs(h - m.target) < 0.00047)
      if (Math.abs(c.depth - h) > 0.00045 || done) {
        const old = c.depth
        c.depth = done ? m.target : h
        // Full-precision heights always feed the next tyre. Skip writing
        // the visual map only when the encoded 8-bit elevation is identical.
        if (
          Math.round(old * (127 / 0.12)) !== Math.round(c.depth * (127 / 0.12))
        )
          markChanged(m.i, m.j, c, cx, cz)
      }
      if (m.mayShed && tick >= 8) {
        m.mayShed = false
        if (
          bed.marks.get((m.i + 32768) * 65536 + m.j + 32768) === c &&
          avalanche.start(m)
        )
          m.loose = 0
      }
      if (m.loose && tick >= 18) {
        // A new heel cannot shed material a second time. Suppress it
        // under another footprint, or when the emitting cell was evicted.
        if (bed.marks.get((m.i + 32768) * 65536 + m.j + 32768) === c) {
          runout.push(m.tx, m.tz, m.tx - m.i, m.tz - m.j, m.loose)
        }
        m.loose = 0
      }
      if (done) retire(i)
    }
    avalanche.tick()
    // Resolve the releases after the sweep. Otherwise a left turn and
    // its mirror would see the neighbour at different stages of settling.
    for (let i = 0; i < runout.length; i += 5) {
      const x = runout[i],
        z = runout[i + 1],
        amount = runout[i + 4]
      const c = bed.marks.get((x + 32768) * 65536 + z + 32768)
      const a = c?.motion >= 0 ? active[c.motion] : null
      if (c && (c.depth < 0 || c.depth > 0.042 || (a && a.peak > 0.052)))
        continue
      const settled = a ? a.target : c?.depth || 0
      const top = (c?.depth || 0) + amount
      elevate(
        x,
        z,
        runout[i + 2],
        runout[i + 3],
        top,
        Math.min(0.96, (settled + 0.78 * amount) / top),
      )
    }
  }
}
