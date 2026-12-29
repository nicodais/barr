import { BufferAttribute, BufferGeometry } from 'three/webgpu'

// Dimensions in metres. A rim is one opaque mesh with a ventilated centre.
// Every version uses the same barrel, bolt circle and spoke endpoints. The
// two spoke webs share a rotor and hub so a wheel works on either side.
export function forge(style, road = false) {
  const lock = style === 'beadlock',
    steel = style === 'steel'
  const r = lock ? 0.228 : steel ? 0.217 : 0.258
  const metal = [],
    normal = [],
    color = [],
    indices = []
  const tau = 2 * Math.PI,
    count = road ? 24 : 48
  const silver = [1.04, 1.025, 0.994],
    lip = [1.19, 1.16, 1.116],
    steelGrey = [0.413, 0.419, 0.418]
  const graphite = [0.129, 0.134, 0.143],
    shadow = [0.044, 0.046, 0.055],
    bronze = [0.729, 0.429, 0.181]
  const cap = lock ? bronze : silver
  const face = steel ? steelGrey : lock ? graphite : [0.77, 0.787, 0.81]
  const side = steel ? graphite : lock ? shadow : [0.192, 0.21, 0.246]
  function vertex(x, y, z, nx, ny, nz, shade) {
    const idx = metal.length / 3
    metal.push(x, y, z)
    normal.push(nx, ny, nz)
    color.push(...shade)
    return idx
  }
  function tri(s, a, b, c) {
    if (s > 0) indices.push(a, b, c)
    else indices.push(a, c, b)
  }
  // Independent lathe segments preserve hard machining lines. Normals are
  // continuous around the circumference, including at the closing meridian.
  function turned(s, profile, n = count) {
    for (let k = 1; k < profile.length; k++) {
      const [r0, x0] = profile[k - 1],
        [r1, x1, shade] = profile[k]
      const a = r1 - r0,
        b = x0 - x1,
        inv = 1 / Math.hypot(a, b)
      const start = metal.length / 3
      for (let j = 0; j < n; j++) {
        const angle = (j * tau) / n,
          c = Math.cos(angle),
          d = Math.sin(angle)
        vertex(
          s * x0,
          c * r0,
          d * r0,
          s * a * inv,
          c * b * inv,
          d * b * inv,
          shade,
        )
        vertex(
          s * x1,
          c * r1,
          d * r1,
          s * a * inv,
          c * b * inv,
          d * b * inv,
          shade,
        )
      }
      for (let j = 0; j < n; j++) {
        const i = start + 2 * j,
          next = start + 2 * ((j + 1) % n)
        if (r0 > 0) tri(s, i, i + 1, next)
        if (r1 > 0) tri(s, i + 1, next + 1, next)
      }
    }
  }
  function flat(s, a, b, c, d, shade) {
    const i = b[0] - a[0],
      j = b[1] - a[1],
      k = b[2] - a[2]
    const l = d[0] - a[0],
      m = d[1] - a[1],
      n = d[2] - a[2]
    const nx = j * n - k * m,
      ny = k * l - i * n,
      nz = i * m - j * l
    const inv = s / Math.hypot(nx, ny, nz),
      first = metal.length / 3
    for (const p of [a, b, c, d])
      vertex(...p, nx * inv, ny * inv, nz * inv, shade)
    tri(s, first, first + 1, first + 2)
    tri(s, first + 2, first + 3, first)
  }
  function bolt(s, y, z, x, thickness, width, paint) {
    const start = metal.length / 3
    for (let j = 0; j < 6; j++) {
      const angle = (tau * j) / 6
      vertex(
        s * (x + thickness),
        y + width * Math.cos(angle),
        z + width * Math.sin(angle),
        s,
        0,
        0,
        paint,
      )
    }
    for (let j = 1; j < 5; j++) tri(s, start, start + j, start + j + 1)
    if (!thickness) return
    for (let j = 0; j < 6; j++) {
      const a = (j * tau) / 6,
        b = ((j + 1) * tau) / 6
      const end0 = y + width * Math.cos(a),
        end1 = z + width * Math.sin(a)
      const off0 = y + width * Math.cos(b),
        off1 = z + width * Math.sin(b)
      flat(
        s,
        [s * x, end0, end1],
        [s * x, off0, off1],
        [s * (x + thickness), off0, off1],
        [s * (x + thickness), end0, end1],
        steelGrey,
      )
    }
  }
  function spoke(s, angle, fork) {
    const cos = Math.cos(angle),
      sin = Math.sin(angle)
    const sections = road ? [0, 0.64, 1] : [0, 0.26, 0.66, 1]
    let previous
    for (const t of sections) {
      const radius = 0.062 + (r - 0.073) * t
      const offset =
        fork * (0.005 + t * (lock ? 0.02 : 0.037)) +
        (steel ? 0 : 0.009) * Math.sin(t * Math.PI)
      const width = steel
        ? 0.025 + 0.027 * t - 0.009 * Math.sin(Math.PI * t)
        : lock
          ? 0.012 + 0.005 * t
          : 0.01 + 0.006 * t
      const front = 0.126 + 0.013 * t - 0.017 * Math.sin(t * Math.PI)
      const back = front - 0.026
      const guides = road
        ? [
            [back, -1],
            [front, -1],
            [front, 1],
            [back, 1],
          ]
        : [
            [back, -0.91],
            [front - 0.005, -1],
            [front, -0.67],
            [front, 0.67],
            [front - 0.005, 1],
            [back, 0.91],
          ]
      const loop = guides.map(([x, q]) => {
        const v = offset + width * q
        return [s * x, cos * radius - sin * v, sin * radius + cos * v]
      })
      if (previous)
        for (let j = 0; j < loop.length; j++) {
          const next = (j + 1) % loop.length
          const tint = road
            ? [side, face, side, shadow]
            : [
                side,
                lock ? steelGrey : silver,
                face,
                lock ? steelGrey : silver,
                side,
                shadow,
              ]
          flat(s, previous[j], loop[j], loop[next], previous[next], tint[j])
        }
      previous = loop
    }
  }
  for (const s of [-1, 1]) {
    // Recess the brake disc behind the spokes. The fixed caliper clears
    // the moving web, as well as the inside of the bead seat.
    turned(
      s,
      road
        ? [
            [0, 0.153],
            [0.032, 0.153, cap],
            [0.04, 0.135, shadow],
            [0.068, 0.135, face],
            [0.077, 0.116, side],
            [0.077, 0.019, shadow],
            [0.151, 0.019, graphite],
            [0.151, 0, shadow],
          ]
        : [
            [0, 0.153],
            [0.025, 0.153, cap],
            [0.03, 0.149, lip],
            [0.031, 0.139, side],
            [0.037, 0.139, shadow],
            [0.04, 0.144, silver],
            [0.043, 0.14, steelGrey],
            [0.07, 0.14, face],
            [0.077, 0.13, face],
            [0.077, 0.051, side],
            [0.094, 0.033, graphite],
            [0.094, 0.018, shadow],
            [0.103, 0.018, graphite],
            [0.105, 0.018, steelGrey],
            [0.146, 0.018, [0.223, 0.224, 0.226]],
            [0.151, 0.018, steelGrey],
            [0.154, 0.012, shadow],
            [0.154, 0, shadow],
          ],
      road ? 16 : 36,
    )
    turned(
      s,
      road
        ? [
            [r - 0.02, 0],
            [r - 0.02, 0.126, shadow],
            [r - 0.026, 0.15, side],
            [r - 0.02, 0.159, face],
            [r + 0.006, 0.16, cap],
            [r + 0.009, 0.147, lip],
            [r, 0, shadow],
          ]
        : [
            [r - 0.019, 0],
            [r - 0.019, 0.094, shadow],
            [r - 0.022, 0.12, side],
            [r - 0.022, 0.141, side],
            [r - 0.027, 0.153, graphite],
            [r - 0.023, 0.157, lip],
            [r - 0.02, 0.153, side],
            [r - 0.014, 0.158, face],
            [r - 0.012, 0.162, cap],
            [r + 0.002, 0.162, cap],
            [r + 0.007, 0.157, lip],
            [r + 0.007, 0.142, graphite],
            [r, 0, shadow],
          ],
    )
    for (let j = 0; j < 6; j++) {
      const a = ((j + 0.5) * tau) / 6
      bolt(
        s,
        0.056 * Math.cos(a),
        0.056 * Math.sin(a),
        road ? 0.136 : 0.138,
        road ? 0 : 0.012,
        0.008,
        lock ? lip : shadow,
      )
    }
    if (lock && !road)
      for (let j = 0; j < 20; j++) {
        const a = (j * tau) / 20
        bolt(
          s,
          (r - 0.004) * Math.cos(a),
          (r - 0.004) * Math.sin(a),
          0.159,
          0.009,
          0.0058,
          lip,
        )
      }
    if (!road)
      for (let j = 0; j < 30; j++) {
        const a = ((j + 0.17) * tau) / 30
        const ring = 0.136 + (j % 2) * 0.006
        bolt(
          s,
          ring * Math.cos(a),
          ring * Math.sin(a),
          0.0186,
          0,
          0.0046,
          shadow,
        )
      }
    const spokes = steel ? 10 : lock ? 8 : 6
    for (let j = 0; j < spokes; j++) {
      const angle = (j * tau) / spokes
      if (steel) spoke(s, angle, 0)
      else for (const sign of [-1, 1]) spoke(s, angle, sign)
    }
  }
  const result = new BufferGeometry()
  const field = (a) => new BufferAttribute(new Float32Array(a), 3)
  result.setAttribute('position', field(metal))
  result.setAttribute('normal', field(normal))
  result.setAttribute('color', field(color))
  result.setIndex(indices)
  result.computeBoundingSphere()
  return result
}
