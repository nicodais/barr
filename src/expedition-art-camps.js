import * as T from 'three/webgpu'
import {
  Batch,
  local,
  pool,
  groundMaterial,
  textile,
  tau,
  hash,
} from './expedition-art-mesh.js'
import { showTrucks } from './expedition-art-parking.js'

const steel = 0x565152,
  wood = 0x754934,
  wire = 0x292322,
  canvas = 0xf1dfbf,
  ember = 0xff933c
const weave = [0.014, 0.486, 0.013, 0.483]
const clay = [0x703327, 0x934025, 0x422e25, 0xa56338]
const linen = [0xe8dfca, 0xfeeccc, 0x322427, 0xb25228, 0x32464a, 0xe6d2ba]
const leather = [0x7b432a, 0xc28457, 0xb0734e, 0x965530]

function halo(light, f, x, y, z, r, hue, power, n = 10) {
  const center = light.v(f(x, y, z), hue, power, 0.5, 0.5, 0.86)
  for (let i = 0; i < n; i++) {
    const a = (i * tau) / n
    const k = light.v(
      f(x + r * Math.cos(a), y + r * Math.sin(a), z),
      hue,
      power,
      0.5,
      0.5,
      0,
    )
    light.ids.push(center, k, center + 1 + ((i + 1) % n))
  }
}

function rodAt(batch, f, x, z, h, r = 0.047, ink = wood) {
  batch.rod(
    f(x, f.ground(x, z) - 0.41, z),
    f(x, h, z),
    r,
    ink,
    6,
    0.78 * r,
    true,
  )
}

// All the flags, glowing lanterns and moving embers in a row share two
// vertex streams. Their phases are a pure function of the event clock.
function decorations(site, canopy) {
  const cloth = new Batch(),
    lit = new Batch(),
    wind = [],
    flames = []
  const lamp = site.own(
    new T.MeshBasicMaterial({
      vertexColors: true,
      side: T.DoubleSide,
    }),
  )
  function pennant(solid, f, x, z, height, banner = false, scale = 1) {
    const y = f.ground(x, z),
      w = scale * (banner ? 1.73 : 1.29)
    const h = scale * (banner ? 6.7 : 4.27)
    const seed = hash(wind.length + 11) * tau
    const edge = banner ? 0.519 : 0.018
    const low = banner ? 0.013 : 0.515
    site.contacts?.post(f, x, z, height)
    rodAt(solid, f, x, z, y + height, 0.064, steel)
    solid.rod(
      f(x, y + height, z),
      f(x + w * 0.7, y + height - 0.17, z),
      0.035,
      steel,
    )
    for (let j = 0; j <= 8; j++)
      for (let i = 0; i < 4; i++) {
        const a = i / 3,
          b = j / 8
        const shape = banner ? 1 : 0.69 + 0.31 * Math.sin(b * Math.PI)
        const d = w * a * shape
        const p = f(
          x + 0.044 + d,
          y + height - 0.12 - h * b - 0.101 * a * a,
          z + 0.053 * d * Math.sin(b * 7),
        )
        const k = cloth.v(
          p,
          0xffffff,
          0.93 + 0.07 * Math.cos(b * 11),
          edge + a * 0.461,
          low + b * 0.468,
        )
        if (i && j) cloth.join(k - 5, k - 1, k, k - 4)
        if (i) wind.push({ k, p, seed: seed + b * 7 - d * 0.61, d })
      }
  }
  function fire(solid, light, shade, f, x, z) {
    const y = f.ground(x, z)
    pool(shade, f, x, z, 1.51, 1.42, 0x150e09, 0.8, 6)
    pool(light, f, x, z, 3.93, 3.79, 0xff6216, 0.67, 10, 2.5, 1.23)
    halo(light, f, x, y + 0.65, z, 0.99, 0xff7623, 0.37)
    for (let i = 0; i < 10; i++) {
      const a = (i * tau) / 10
      const u = x + Math.sin(a) * 0.67,
        v = z + Math.cos(a) * 0.67
      const g = f.ground(u, v)
      solid.rod(
        f(u, g - 0.07, v),
        f(u, g + 0.19 + 0.07 * hash(i + 13), v),
        0.24,
        clay[i % 4],
        5,
        0.19,
        true,
      )
      const dx = 0.41 * Math.sin(a),
        dz = 0.41 * Math.cos(a)
      solid.rod(
        f(x + dx, y + 0.088, z + dz),
        f(x - dx * 0.72, y + 0.29, z - dz * 0.72),
        0.053,
        wire,
        5,
      )
    }
    for (let i = 0; i < 13; i++) {
      const a = (i * tau) / 13
      const r = 0.23 * hash(i * 13 + 6),
        u = x + r * Math.sin(a),
        v = z + r * Math.cos(a)
      const h = 0.58 + 0.61 * hash(i + 154)
      const d = 0.09 + 0.07 * hash(i + 61)
      const l = lit.v(f(u - d, y + 0.17, v - 0.13), ember, 2.1)
      lit.v(f(u + d, y + 0.16, v + 0.04), 0xffcf4f, 2.95)
      lit.v(f(u, y + 0.18, v + 0.19), 0xff6425, 2.2)
      const p = f(u, y + h, v),
        k = lit.v(p, 0xfa4718, 0.99)
      lit.ids.push(l, l + 1, k, l + 1, l + 2, k, l + 2, l, k)
      flames.push({ k, p, h, a })
    }
  }
  function finish() {
    const result = []
    for (const [batch, mat, list, name] of [
      [cloth, canopy, wind, 'Rally pennants'],
      [lit, lamp, flames, 'Lamps and embers'],
    ]) {
      const mesh = batch.mesh(mat, name)
      result.push(mesh)
      if (!mesh) continue
      site.add(mesh, 0, Infinity)
      if (!list.length) continue
      const geometry = mesh.geometry
      geometry.boundingSphere.radius += 1.7
      const attr = geometry.attributes.position
      attr.setUsage(T.DynamicDrawUsage)
      let last = -1
      site.motion.push((time) => {
        const tick = Math.floor(time * (site.mobile ? 20 : 36))
        if (tick === last) return
        last = tick
        if (list === wind) {
          for (const { p, d, seed, k } of list) {
            const phase = seed + time * 3.7
            attr.setXYZ(
              k,
              p[0] + 0.077 * d * Math.sin(phase * 0.83),
              p[1] + 0.038 * d * Math.sin(phase + 2.7),
              p[2] +
                d * (0.29 * Math.sin(phase) + 0.068 * Math.cos(phase * 1.48)),
            )
          }
        } else {
          for (const { p, h, a, k } of list) {
            const q = 10 * time + a * 2
            attr.setXYZ(
              k,
              p[0] + 0.12 * Math.sin(q) + 0.12,
              p[1] + h * (0.24 * Math.cos(q) + 0.12 * Math.sin(3 * q)),
              p[2] + 0.11 * Math.sin(q * 1.38),
            )
          }
        }
        attr.needsUpdate = true
      })
    }
    return result
  }
  return { pennant, fire, finish, lit, cloth }
}

export function spectators(cluster, f, n, seed) {
  const { solid: m, shade } = cluster
  const extent = n * 0.437 + 0.3,
    pieces = Math.ceil(extent * 0.82)
  let prior
  for (let i = 0; i <= pieces; i++) {
    const x = extent * ((i * 2) / pieces - 1),
      z = 1.17
    const y = f.ground(x, z) + 1.06
    rodAt(m, f, x, z, y, 0.053, wire)
    const cap = f(x, y, z)
    if (prior) {
      m.rod(prior, cap, 0.038, ember)
      m.rod(
        [prior[0], prior[1] - 0.47, prior[2]],
        f(x, y - 0.47, z),
        0.023,
        steel,
      )
    }
    prior = cap
  }
  // Individual feet follow the bank. Sleeves and raised arms use real
  // shoulder-elbow-hand chains rather than flat crowd cards.
  for (let i = 0; i < n; i++) {
    const rnd = (a) => hash(seed + i * 397 + a)
    const x = (i - (n - 1) * 0.5) * 0.866 + 0.22 * (rnd(3) - 0.5)
    const z = -0.7 + 0.89 * rnd(27)
    const h = 1.58 + 0.32 * rnd(19),
      y = f.ground(x, z)
    const shirt = linen[Math.floor(rnd(15) * linen.length)]
    const skin = leather[Math.floor(rnd(110) * leather.length)]
    const dress = shirt === linen[0] || shirt === linen[1] || shirt === linen[5]
    for (const side of [-1, 1]) {
      const u = x + side * 0.134
      m.rod(
        f(u, f.ground(u, z) - 0.06, z),
        f(x + side * 0.106, y + 0.47 * h, z),
        0.073,
        dress ? canvas : 0x26242b,
        4,
        0.098,
      )
      const up = rnd(30 + side) > 0.57
      const shoulder = f(x + side * 0.184, y + 0.782 * h, z)
      const elbow = f(
        x + side * (up ? 0.43 : 0.293),
        y + (up ? 0.9 : 0.622) * h,
        z + 0.09,
      )
      const hand = f(
        x + side * (up ? 0.39 : 0.24),
        y + (up ? 1.075 : 0.548) * h,
        z + 0.306,
      )
      m.rod(shoulder, elbow, 0.078, shirt, 4, 0.068)
      m.rod(elbow, hand, 0.061, dress ? shirt : skin, 4, 0.044, true)
    }
    m.rod(
      f(x, y + (dress ? 0.08 : 0.427) * h, z),
      f(x, y + 0.811 * h, z),
      dress ? 0.271 : 0.206,
      shirt,
      6,
      0.223,
      true,
    )
    m.rod(
      f(x, y + 0.831 * h, z),
      f(x, y + 0.97 * h, z + 0.048),
      0.096,
      skin,
      6,
      0.119,
      true,
    )
    m.rod(
      f(x, y + 0.921 * h, z + 0.032),
      f(x, y + h, z + 0.029),
      0.136,
      dress ? canvas : wire,
      6,
      0.102,
      true,
    )
    if (dress)
      m.rod(
        f(x, y + 0.941 * h, z + 0.031),
        f(x, y + 0.962 * h, z + 0.032),
        0.135,
        wire,
        6,
        0.129,
      )
    if (shade) pool(shade, f, x, z, 0.71, 0.44, 0x2a1209, 0.52, 2)
    else cluster.cast(x, z, 0.26, h, 0, 0.82, 0.17)
  }
}

function floodlit(cluster, f, height) {
  const { solid: m, light, decor } = cluster
  const beam = 0xeff5ff
  cluster.contacts?.post(f, 0, 0, height, 0.28, 0.041)
  rodAt(m, f, 0, 0, height, 0.147, steel)
  m.rod(f(0, -0.25, 0), f(0, 0.7, 0), 0.32, 0x746760, 8, 0.284, true)
  m.box(f, 0, 0.87, 0.129, 0.34, 0.48, 0.205, 0xa18c71)
  for (const side of [-1, 1]) {
    m.rod(
      f(0, height - 2.26, 0),
      f(side * 1.46, height - 0.51, 0),
      0.066,
      steel,
    )
    m.rod(
      f(side * 1.47, height - 0.5, 0),
      f(side * 1.47, height + 0.58, 0),
      0.049,
      steel,
    )
  }
  for (let j = 0; j < 2; j++) {
    const y = height - 0.39 + j * 0.797
    m.rod(f(-1.79, y, -0.081), f(1.79, y, -0.081), 0.063, steel, 5, 0.062, true)
    for (let i = -2; i <= 2; i++) {
      const x = i * 0.692
      m.box(f, x, y, 0.051, 0.679, 0.763, 0.22, 0x2f2925)
      decor.lit.face(
        f(x - 0.296, y - 0.321, 0.169),
        f(x + 0.296, y - 0.321, 0.169),
        f(x + 0.296, y + 0.321, 0.173),
        f(x - 0.296, y + 0.321, 0.173),
        beam,
        2.4,
      )
    }
  }
  halo(light, f, 0, height, 0.39, 3.52, beam, 0.38)
  // Soft spill under each mast reaches far enough across the hill to mark
  // the grade at night. It follows a coarse, banked surface grid.
  pool(light, f, 0, 8, 10, 14, beam, 0.255, 12, 1.3, 0.74)
  pool(cluster.shade, f, 0, 0, 1.21, 1.33, 0x200e0a, 0.57, 4)
}

function camp(cluster, f, palette, small = false) {
  const { solid: m, light, shade, decor } = cluster
  const half = small ? 3.77 : 6.46,
    d = small ? 2.32 : 3.62
  const pole = small ? 3.12 : 4.76
  const edge = small ? 2.13 : 2.84
  // Let the stakes meet the ground but keep an approximately taut roof.
  // The central ridge is continuous, the short spans at each side sag independently.
  const dx = (f.ground(half, 0) - f.ground(-half, 0)) / (2 * half)
  const dz = (f.ground(0, d) - f.ground(0, -d)) / (2 * d)
  const grade = (x, z) => 0.74 * (dx * x + dz * z)
  let clear = 0
  for (let x of [-half, 0, half])
    for (let z of [-d, 0, d])
      clear = Math.max(clear, f.ground(x, z) - grade(x, z) - 0.45)
  const top = (x, z) => {
    const q = Math.abs(z / d),
      j = Math.abs(x / half)
    const sag = (small ? 0.24 : 0.46) * Math.sin(j * Math.PI) ** 2
    return (
      grade(x, z) +
      clear +
      edge +
      (pole - edge) * (1 - q) ** 1.45 -
      sag -
      0.098 * Math.sin(q * Math.PI)
    )
  }
  for (const x of [-half, 0, half]) {
    for (const z of [-d, 0, d]) {
      const h = top(x, z)
      cluster.contacts?.post(f, x, z, h - f.ground(x, z))
      rodAt(m, f, x, z, h + 0.12, z === 0 ? 0.082 : 0.049, wood)
      if (x && z) {
        const u = x * 1.26,
          v = z * 1.22
        m.rod(f(x, h, z), f(u, f.ground(u, v) - 0.08, v), 0.018, canvas, 4)
      }
    }
    const y = top(x, d) - 0.53
    m.rod(f(x, y + 0.23, d), f(x, y + 0.48, d), 0.018, wire, 4)
    decor.lit.rod(
      f(x, y, d),
      f(x, y + 0.24, d),
      0.093,
      0xffb550,
      6,
      0.079,
      true,
    )
    halo(light, f, x, y + 0.1, d + 0.11, 0.84, 0xff9c36, 0.84)
    pool(light, f, x, d, 2.37, 1.9, 0xff8718, 0.29, 6)
  }
  const seam = palette % 2 === 0 ? canvas : clay[2]
  for (let j = 0; j < 8; j++)
    for (let i = 0; i < 12; i++) {
      const x0 = half * (i / 6 - 1),
        x1 = half * ((i + 1) / 6 - 1),
        z0 = d * (j / 4 - 1),
        z1 = d * ((j + 1) / 4 - 1)
      const color = i % 6 === 2 || i % 6 === 3 ? seam : clay[palette]
      const a = f(x0, top(x0, z0), z0),
        b = f(x1, top(x1, z0), z0)
      const c = f(x1, top(x1, z1), z1),
        e = f(x0, top(x0, z1), z1)
      m.face(a, e, c, b, color, 1 - 0.035 * (i % 2))
      if (j === 7) {
        const lip = 0.28 + 0.12 * (i % 3 === 1)
        m.face(
          f(x0, top(x0, d) - lip, d),
          f(x1, top(x1, d) - lip, d),
          c,
          e,
          canvas,
          0.83,
          weave,
        )
      }
      if (j === 0) {
        m.face(
          f(x0, f.ground(x0, z0) - 0.13, z0),
          f(x1, f.ground(x1, z0) - 0.13, z0),
          b,
          a,
          canvas,
          0.26,
          weave,
        )
      }
      if (i === 0 || i === 11) {
        const x = i === 0 ? x0 : x1
        if (j >= 5) continue
        m.face(
          f(x, f.ground(x, z0) - 0.23, z0),
          f(x, f.ground(x, z1) - 0.23, z1),
          f(x, top(x, z1), z1),
          f(x, top(x, z0), z0),
          canvas,
          0.52,
          weave,
        )
      }
    }
  for (let i = -2; i <= 2; i++) {
    const x = i * 0.321 * half
    m.box(
      f,
      x,
      f.ground(x, -0.56 * d) + 0.13,
      -0.56 * d,
      0.291 * half,
      0.32,
      0.8,
      clay[(palette + 1) % 4],
    )
  }
  pool(shade, f, 0, 0.22, half * 1.42, d * 1.55, 0x24120a, 0.8, 10, 0.68)
  decor.fire(m, light, shade, f, 0.36 * half, d + 1.7)
  decor.pennant(
    m,
    f,
    -half - 1.21,
    d - 0.51,
    small ? 5.5 : 7.1,
    false,
    small ? 0.74 : 1.07,
  )
}

function fuel(cluster, f) {
  const { solid: m, shade, light, decor } = cluster
  cluster.contacts?.post(f, 0, 0, 5.08, 0.16)
  cluster.contacts?.post(f, 0, 0.43, 1, 0.7, 0.043)
  rodAt(m, f, 0, 0, 5.08, 0.078, steel)
  m.box(f, 0, 0.41, 0, 0.92, 0.97, 0.81, wood)
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 0.425
    const y = f.ground(x, 0.91) + 0.26
    m.box(f, x, y, 0.91, 0.39, 0.53, 0.236, i === 1 ? 0x676445 : 0xbd4320)
    m.rod(
      f(x - 0.117, y + 0.315, 0.91),
      f(x + 0.116, y + 0.315, 0.91),
      0.026,
      wire,
    )
    m.rod(
      f(x - 0.141, y + 0.244, 0.91),
      f(x - 0.11, y + 0.32, 0.91),
      0.025,
      wire,
    )
    m.rod(
      f(x + 0.138, y + 0.247, 0.91),
      f(x + 0.11, y + 0.32, 0.91),
      0.025,
      wire,
    )
  }
  decor.lit.rod(f(0, 4.03, 0), f(0, 5.02, 0), 0.298, 0xff6612, 8, 0.298, true)
  for (const y of [4.03, 5.02])
    m.rod(f(0, y - 0.07, 0), f(0, y + 0.07, 0), 0.37, wire, 8, 0.35, true)
  halo(light, f, 0, 4.5, 0.42, 2.3, 0xff6c17, 2.3)
  pool(shade, f, 0, 0.4, 1.8, 1.9, 0x32180d, 0.62, 6)
  pool(light, f, 0, 0.24, 4.7, 5.4, 0xff6816, 0.42, 8)
}

// The mobile chase camera sees very little of the sides in portrait.
// Cables between the two banks give the festival a visible horizon and
// show where the track goes after blind jumps, even in that narrow view.
function festoon(site, cluster, s) {
  const {
    solid,
    light,
    decor: { lit },
  } = cluster
  const f = local(site.course.point(s), site.floor)
  const extent = site.course.width + 7
  const incline = (f.ground(extent, 0) - f.ground(-extent, 0)) * 0.5
  const drape = (t) => 5.8 * t * t + incline * t
  let low = 11
  for (let k = -18; k <= 18; k++) {
    const t = k / 18
    low = Math.max(low, f.ground(t * extent, 0) + 10.8 - drape(t))
  }
  for (const side of [-1, 1]) {
    const y = low + drape(side)
    site.contacts?.post(f, side * extent, 0, y)
    rodAt(solid, f, side * extent, 0, y + 0.21, 0.142, steel)
    solid.rod(
      f(side * extent, y - 0.25, 0),
      f(side * extent, y + 0.21, 0),
      0.19,
      wire,
      6,
    )
  }
  const n = site.mobile ? 20 : 26
  let prev
  for (let i = 0; i <= n; i++) {
    const t = (i * 2) / n - 1
    const x = t * extent,
      y = low + drape(t)
    const a = f(x, y, 0),
      b = f(x, y - 0.074, 0)
    if (prev) solid.face(prev[0], prev[1], b, a, wire)
    prev = [a, b]
    if (!i || i === n) continue
    const accent = i % 3 === 1
    const r = accent ? 0.298 : 0.19,
      h = accent ? 0.81 : 0.555
    const hue = accent ? 0xff6920 : 0xffb24d
    const start = lit.v(f(x - 0.08, y, 0), wire, 0.65)
    lit.v(f(x + 0.08, y, 0), wire, 0.65)
    lit.v(f(x + r, y - 0.21, 0), hue, 1.1)
    lit.v(f(x + r * 0.56, y - h, 0), 0xffeba4, 2.41)
    lit.v(f(x - r * 0.56, y - h, 0), 0xffeba4, 2.41)
    lit.v(f(x - r, y - 0.21, 0), hue, 1.1)
    lit.join(start, start + 1, start + 2, start + 5)
    lit.join(start + 5, start + 2, start + 3, start + 4)
    halo(light, f, x, y - h * 0.65, -0.02, accent ? 1.22 : 1.01, hue, 0.89, 6)
  }
  pool(light, f, 0, 0, 20, 7, 0xff973d, 0.21, 6, 1.3)
}

function paperLanterns(site, cluster, s, side) {
  const {
    light,
    decor: { lit },
  } = cluster
  const f = local(site.course.point(s, side * 39), site.floor)
  const rand = (i) => hash(i + 374 * s)
  for (let i = 0; i < (site.mobile ? 9 : 16); i++) {
    const x = side * (24 * rand(13 + i) - 11)
    const z = 48 * rand(63 + i) - 7
    const y = 11 + 21 * rand(131 + i)
    const w = 0.36 + 0.14 * rand(21 + i)
    const h = 2.56 * w
    const hue = i % 3 === 1 ? 0xff4b0d : 0xff7c27
    const root = lit.xyz.length / 3
    const n = 5
    for (let k = 0; k < n; k++) {
      const a = (tau * k) / n
      const u = w * Math.cos(a),
        v = w * Math.sin(a)
      const j = root + 2 * k,
        m = root + 2 * ((k + 1) % n)
      lit.v(f(x + u * 0.64, y, z + v * 0.64), 0xffdd86, 1.8)
      lit.v(f(x + u, y + h, z + v), hue, 0.73)
      lit.join(j, m, m + 1, j + 1)
    }
    halo(light, f, x, y + 0.44 * h, z - w, 2.25, hue, 0.59, 6)
  }
}

export function paddocks(site) {
  const material = site.own(
    new T.MeshStandardMaterial({
      map: site.own(textile()),
      vertexColors: true,
      roughness: 0.84,
      metalness: 0.035,
      side: T.DoubleSide,
    }),
  )
  const shadeMat = site.own(groundMaterial())
  const lightMat = site.own(groundMaterial(true))
  const decor = decorations(site, material)
  const { course, mobile } = site
  const groups = []
  // Course sectors are contiguous along the distance axis. Keep one GPU buffer
  // per surface, and submit the same range for the structures, flames,
  // pennants and contact marks, so distant lights cannot float on their own.
  const solid = new Batch(),
    shade = new Batch(true),
    light = new Batch(true)
  const batches = [solid, shade, light, decor.cloth, decor.lit]
  const offsets = () => batches.map((b) => b.ids.length)
  const at = (s, side, d = 7, turn = 0) =>
    local(
      course.point(s, (course.width + d) * side),
      site.floor,
      -side * Math.PI * 0.5 + turn,
    )
  function area(station, range) {
    groups.push({ station, range, offset: offsets() })
    return { solid, shade, light, decor, contacts: site.contacts }
  }
  if (course.id === 'moreeb') {
    for (let i = 0; i < 4; i++) {
      const c = area(77 + 154 * i, mobile ? 246 : 465)
      for (let j = 0; j < 3; j++) {
        const s = 32 + 51 * (i * 3 + j)
        for (const side of [-1, 1])
          floodlit(c, at(s, side, 7, -side * 0.58), 11.3)
      }
      for (const side of [-1, 1]) {
        const s = [52, 226, 399, 595][i]
        spectators(
          c,
          at(s, side, 7.5),
          i === 0 || i === 3 ? 13 : 7,
          930 + i * 17 + side,
        )
        decor.pennant(c.solid, at(s + 10, side, 6), 0, 0, 7.7)
        if (i === 3) {
          const top = at(course.length, side, 7.27, side * 1.12)
          decor.pennant(c.solid, top, 0, 0, 10.5, true, 1.29)
        }
      }
    }
  } else if (course.id === 'quarter') {
    for (const [j, s] of [0, 467, 958, 1455, 1952].entries()) {
      const c = area(s, 384)
      camp(c, at(s, 1, [11, 20, 11, 14, 11][j]), j % 4, true)
      fuel(c, at((j * course.length) / 4, 1, 5.7))
    }
  } else {
    const zones = [
      [8, 14, -1],
      [212, 11, 1],
      [364, 11, -1],
      [568, 11, 1],
      [706, 20, 1],
      [849, 11, 1],
    ]
    const strands = [
      [42, 95],
      [167, 249],
      [317, 425],
      [515, 594],
      [655, 752],
      [811, 868],
    ]
    for (const [i, [s, d, side]] of zones.entries()) {
      const c = area(s, mobile ? 211 : 365)
      camp(c, at(s, side, d), i % 4)
      spectators(c, at(s, -side, 7.1), mobile ? 6 : 15, 57 + i * 160)
      decor.pennant(c.solid, at(s + 13, -side, 6.1), 0, 0, 8.43)
      if (i % 2 === 0) camp(c, at(s + 18, side, d), 1, true)
      for (const station of strands[i]) festoon(site, c, station)
      paperLanterns(site, c, s, side)
    }
    showTrucks(site)
  }
  const end = offsets()
  const structures = solid.mesh(material, 'Course structures')
  const contact = shade.mesh(shadeMat, 'Sand contact')
  const lights = light.mesh(lightMat, 'Flood and fire glow')
  structures.castShadow = !site.mobile
  contact.renderOrder = 1
  lights.renderOrder = 2
  const meshes = [structures, contact, lights]
  for (const mesh of meshes) site.add(mesh, 0, Infinity)
  meshes.push(...decor.finish())
  site.motion.push((time, progress, wall, night) => {
    lightMat.opacity = 0.12 + 0.88 * night
    let begin = -1,
      last = -1
    for (let k = 0; k < groups.length; k++) {
      const { station, range } = groups[k]
      if (Math.abs(progress - station) >= range) continue
      if (begin < 0) begin = k
      last = k
    }
    for (let i = 0; i < meshes.length; i++) {
      const mesh = meshes[i]
      if (!mesh) continue
      mesh.visible = begin >= 0
      if (!mesh.visible) continue
      const a = groups[begin].offset[i],
        b = (groups[last + 1]?.offset ?? end)[i]
      mesh.geometry.setDrawRange(a, b - a)
    }
  })
}
