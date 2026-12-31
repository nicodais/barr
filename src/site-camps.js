// Desert rest stops. Common craft details share the cloth, wood and
// metal batches. No point lights or individual draws per cushion, cup or tassel.
import { Batch, tau, hash } from './expedition-art-mesh.js'
import { summit } from './summit.js'
import { label } from './parts.js'

const date = 0x60402a,
  cedar = 0x70412a,
  flax = 0xc39663,
  bone = 0xf3e4bb
const dark = 0x2b2220,
  oxblood = 0x791f18,
  gold = 0xe6a44d,
  bronze = 0xb57837
const carpet = [0.016, 0.484, 0.014, 0.482]
const sides = [-1, 1]

// Sweep rings through a vessel or a turned wooden post.
function lathe(b, f, x, y, z, profile, ink, n = 14, depth = 1) {
  for (let j = 0; j < profile.length; j++) {
    const [h, r, d = 0] = profile[j]
    const base = b.xyz.length / 3
    for (let i = 0; i < n; i++) {
      const a = (tau * i) / n
      const k = b.v(
        f(x + r * Math.sin(a), y + h, z + r * depth * Math.cos(a) + d),
        ink,
        j ? 0.96 : 0.59,
      )
      if (j) {
        const m = base + ((i + 1) % n)
        b.join(k - n, m - n, m, k)
      }
    }
  }
}
function kettle({ metal: m, f }, x, y, z, s) {
  const shape = [
    [0, 0.11],
    [0.03, 0.13],
    [0.08, 0.145],
    [0.21, 0.155],
    [0.29, 0.098],
    [0.36, 0.09],
    [0.39, 0.14],
    [0.4, 0.14],
    [0.42, 0.107],
    [0.464, 0.095],
    [0.508, 0.028],
    [0.544, 0.033],
    [0.561, 0.004],
  ]
  lathe(
    m,
    f,
    x,
    y,
    z,
    shape.map(([h, r]) => [h * s, r * s]),
    gold,
    18,
  )
  for (const [sign, path] of [
    [
      1,
      [
        [0.1, 0.14, 0.069],
        [0.21, 0.25, 0.048],
        [0.26, 0.39, 0.026],
        [0.35, 0.44, 0.013],
      ],
    ],
    [
      -1,
      [
        [0.086, 0.36, 0.018],
        [0.23, 0.4, 0.021],
        [0.26, 0.29, 0.018],
        [0.232, 0.2, 0.019],
        [0.138, 0.16, 0.017],
      ],
    ],
  ]) {
    for (let i = 1; i < path.length; i++) {
      const [a, b, r] = path[i - 1],
        [c, d, t] = path[i]
      m.rod(
        f(x + a * sign * s, y + b * s, z),
        f(x + c * sign * s, y + d * s, z),
        r * s,
        sign > 0 ? gold : bronze,
        9,
        t * s,
      )
    }
  }
}
function lantern({ f, metal: m, light }, x, y, z, h) {
  m.rod(f(x, h, z), f(x, y + 0.23, z), 0.009, dark)
  for (const s of sides)
    m.rod(
      f(x, y + s * 0.12, z),
      f(x, y + s * 0.21, z),
      0.117,
      bronze,
      8,
      0.048,
      true,
    )
  light.rod(f(x, y - 0.119, z), f(x, y + 0.119, z), 0.075, 0xffcd7b, 8)
  for (let i = 0; i < 4; i++) {
    const u = x + Math.sin(i * 1.57) * 0.086,
      v = z + Math.cos(i * 1.57) * 0.086
    m.rod(f(u, y - 0.125, v), f(u, y + 0.125, v), 0.009, dark, 4)
  }
}
// Tensioned cloth sags between supports. Horizontal stripes follow the
// warp of the fabric across the ridge and down the side screens.
function shelter(ctx, w, d, eave, rise, shade, sideWall = false) {
  const { body: b, fine, f, cast } = ctx
  const point = (u, v) => {
    const h =
      eave +
      rise * (1 - Math.abs(v)) -
      0.24 * (1 - u * u) -
      0.14 * Math.sin(Math.abs(v) * Math.PI) +
      0.028 * Math.sin(u * 36 + v)
    return f(w * u, h, v * d)
  }
  for (let i = 0; i < 24; i++) {
    const u = i / 12 - 1,
      u1 = (i + 1) / 12 - 1
    for (let j = -9; j < 9; j++) {
      const v = j / 9,
        t = (j + 1) / 9
      b.face(
        point(u, v),
        point(u, t),
        point(u1, t),
        point(u1, v),
        i % 6 === 0 ? 0x60453a : shade,
        0.99 - 0.036 * (i % 3),
      )
    }
    for (const s of sides) {
      const p = point(u, s),
        q = point(u1, s)
      const edge = (a) => [a[0], a[1] - 0.245, a[2] + s * 0.024]
      b.face(edge(p), edge(q), q, p, bone, 1, [0.016, 0.132, 0.031, 0.19])
      for (let j = 0; j < 4; j++) {
        const x = w * (u + j / 48),
          y = point(x / w, s)[1] - f(0, 0, 0)[1] - 0.24
        fine.rod(
          f(x, y, d * s),
          f(x + 0.032, y - 0.084 - hash(i * 8 + j) * 0.06, d * s + 0.02),
          0.008,
          j % 2 ? oxblood : flax,
          4,
          0.023,
        )
      }
    }
  }
  for (const a of sides) {
    const x = a * w
    for (const s of sides) {
      const z = d * s,
        px = x * 1.28,
        pz = z * 1.36
      b.rod(
        f(x, f.ground(x, z) - 0.25, z),
        f(x, eave + 0.085, z),
        0.106,
        date,
        9,
        0.071,
        true,
      )
      fine.rod(
        f(x, eave, z),
        f(px, f.ground(px, pz) + 0.13, pz),
        0.017,
        flax,
        5,
      )
      fine.rod(
        f(px, f.ground(px, pz) - 0.09, pz),
        f(px, f.ground(px, pz) + 0.23, pz),
        0.053,
        cedar,
        6,
      )
      for (let i = 0; i < 4; i++)
        fine.rod(
          f(x, eave - 0.18 + i * 0.025, z),
          f(x, eave - 0.16 + i * 0.025, z),
          0.089,
          flax,
          9,
        )
      cast(x, z, 0.135, eave)
    }
    b.rod(f(x, eave, -d), f(x, eave + rise, 0), 0.056, cedar)
    b.rod(f(x, eave + rise, 0), f(x, eave, d), 0.056, cedar)
    if (sideWall)
      for (let j = -8; j < 7; j++) {
        const v = j / 9,
          t = (j + 1) / 9
        b.face(
          f(x, 0.28, d * v),
          f(x, 0.28, d * t),
          point(a, t),
          point(a, v),
          0x92573e,
          0.69,
          [0.016, 0.087, 0.014, 0.48],
        )
      }
  }
  b.rod(
    f(-w - 0.24, eave + rise, 0),
    f(w + 0.24, eave + rise, 0),
    0.073,
    date,
    8,
    0.062,
    true,
  )
  for (let i = -2; i <= 2; i++)
    for (let j = -1; j <= 1; j++) {
      const h = eave + rise * (1 - Math.abs(j * 0.67))
      cast(
        w * i * 0.39,
        d * j * 0.65,
        Math.min(w * 0.45, d * 0.68),
        h,
        h - 0.48,
        0.99,
      )
    }
}
function rug({ f, body: b }, x, z, w, d, h = 0.074) {
  const p = (u, v) => f(x + u, f.ground(x + u, z + v) + h, z + v)
  const nx = 14,
    nz = 12
  for (let j = 0; j <= nz; j++)
    for (let i = 0; i <= nx; i++) {
      const u = i / nx,
        v = j / nz
      const k = b.v(
        p((u - 0.5) * w, (v - 0.5) * d),
        bone,
        0.87,
        0.016 + 0.468 * u,
        0.014 + 0.468 * v,
      )
      if (i && j) b.join(k - nx - 2, k - 1, k, k - nx - 1)
    }
}
function tray(ctx, x, z, s = 1) {
  const { f, metal: m, fine } = ctx
  const y = f.ground(x, z) + 0.12
  m.rod(f(x, y, z), f(x, y + 0.058, z), s * 0.52, bronze, 22, 0.56 * s, true)
  kettle(ctx, x - 0.105, y + 0.06, z - 0.078, s)
  for (let j = 0; j < 5; j++) {
    const a = 0.56 * j - 0.37,
      u = x + 0.36 * Math.cos(a) * s,
      v = z + 0.36 * Math.sin(a) * s
    fine.rod(
      f(u, y + 0.052, v),
      f(u, y + 0.157 * s, v),
      0.042 * s,
      bone,
      9,
      0.061 * s,
      true,
    )
    m.rod(f(u, y + 0.138 * s, v), f(u, y + 0.146 * s, v), 0.061 * s, gold, 9)
  }
}
function hearth(ctx, x, z, r, h = 0) {
  const { f, rock: b, body, fine, light, cast } = ctx
  const level = f.ground(x, z) + h
  body.rod(
    f(x, level - 0.13, z),
    f(x, level + 0.072, z),
    r,
    0x261d17,
    24,
    r * 0.93,
    true,
  )
  for (let i = 0; i < 15; i++) {
    const a = (tau * i) / 15,
      u = x + r * Math.cos(a),
      v = z + r * Math.sin(a)
    const p = f.ground(u, v) + h
    b.rod(
      f(u, p - 0.11, v),
      f(u + 0.035, p + 0.13 + 0.115 * hash(i + 12), v),
      0.237 * r,
      i % 2 ? 0x776457 : 0x8f7155,
      6,
      0.18 * r,
      true,
    )
    const dx = x + 0.37 * r * Math.cos(a),
      dz = z + 0.37 * r * Math.sin(a)
    fine.rod(
      f(dx, level + 0.107, dz),
      f(
        x + 0.15 * Math.sin(i),
        level + 0.187 + hash(i) * 0.1,
        z + 0.14 * Math.cos(i),
      ),
      0.053,
      0x43332a,
      7,
      0.027,
      true,
    )
    light.rod(
      f(dx, level + 0.086, dz),
      f(dx + 0.04, level + 0.135, dz),
      0.026,
      0xf56326,
      5,
      0.014,
      true,
    )
  }
  // Exposed coals at the hot centre, fading to dark clinker at the rim.
  for (let i = 0; i < 17; i++) {
    const radius = r * 0.068 * Math.sqrt(i),
      a = i * 2.4
    const u = x + Math.cos(a) * radius,
      v = z + Math.sin(a) * radius
    const heat = i < 4 ? 0xffc873 : i < 10 ? 0xff8224 : 0xac3811
    light.rod(
      f(u, level + 0.074, v),
      f(u + 0.014, level + 0.14 + hash(i + 8) * 0.036, v - 0.01),
      r * 0.072,
      heat,
      6,
      r * 0.053,
      true,
    )
  }
  cast(x, z, r, 0.25)
}
function majlis(ctx) {
  const { body: b, fine, f, cast } = ctx
  shelter(ctx, 4.6, 4.6, 3.52, 1.18, 0x352928, true)
  rug(ctx, 0, 0, 9.06, 8.98, 0.095)
  for (const s of sides) {
    for (let i = -2; i <= 2; i++) {
      const z = i * 1.62,
        x = s * 3.7,
        y = f.ground(x, z) + 0.125
      b.box(f, x, y + 0.15, z, 1.17, 0.32, 1.605, i % 2 ? 0x881e1c : 0x721b16)
      b.box(f, x + s * 0.46, y + 0.574, z, 0.25, 0.64, 1.596, oxblood)
      const face = x + s * 0.32
      b.face(
        f(face, y + 0.24, z - 0.79),
        f(face, y + 0.24, z + 0.79),
        f(face, y + 0.874, z + 0.79),
        f(face, y + 0.874, z - 0.79),
        bone,
        0.95,
        carpet,
      )
      fine.rod(
        f(x, y + 0.44, z - 0.71),
        f(x, y + 0.44, z - 0.29),
        0.18,
        i % 2 ? flax : dark,
        10,
        0.18,
        true,
      )
      fine.box(f, x - s * 0.583, y + 0.185, z, 0.025, 0.034, 1.589, flax)
    }
    for (let i = -1; i <= 1; i++) lantern(ctx, i * 3.06, 2.66, s * 4.49, 3.56)
  }
  hearth(ctx, 0, 0, 0.91, 0.11)
  tray(ctx, -1.75, 1.49, 1.32)
  tray(ctx, 1.92, -1.09)
  const x = 6.2,
    z = -6.2,
    h = f.ground(x, z)
  b.rod(f(x, h - 0.15, z), f(x, h + 6.6, z), 0.084, cedar, 8, 0.044, true)
  for (let i = 0; i < 10; i++) {
    const flag = (t, y) =>
      f(
        x + t * 0.2,
        h + 6.39 - y - 0.21 * (t / 10) ** 2,
        z + 0.19 * Math.sin(0.81 * t),
      )
    b.face(
      flag(i, 1.02),
      flag(i + 1, 1.02),
      flag(i + 1, 0),
      flag(i, 0),
      0x911c12,
      0.8 + 0.17 * Math.sin(0.72 * i),
    )
  }
  cast(x, z, 0.22, 6.5)
}
function coffeehearth(ctx) {
  const { body: b, fine, f, cast } = ctx
  if (ctx.loc.service) shelter(ctx, 3.5, 2.8, 2.8, 0.94, 0x472f28)
  hearth(ctx, 0, 0, 0.69)
  rug(ctx, 0.26, -1.64, 3.1, 1.51)
  tray(ctx, 0.51, -1.55, 1.16)
  kettle(ctx, 0.03, f.ground(0, 0) + 0.245, -0.024, 1.01)
  for (let i = 0; i < 6; i++) {
    const x = -1.14 + 0.155 * (i % 3),
      y = f.ground(x, 0) + 0.084 + 0.108 * (i > 2)
    b.rod(
      f(x, y, -0.18),
      f(x + 0.035, y + 0.027, 0.9),
      0.076,
      i % 2 ? cedar : date,
      8,
      0.067,
      true,
    )
    fine.rod(
      f(x + 0.035, y + 0.027, 0.899),
      f(x + 0.035, y + 0.027, 0.91),
      0.058,
      flax,
      8,
      0.057,
      true,
    )
  }
  cast(-1.05, 0.35, 0.55, 0.32)
}
// Each shift has four copies of the same bilingual sign. Let the last
// board release the single canvas and its mip chain on a scene change.
let teaSign,
  signUsers = 0
function shopSign(standard) {
  teaSign ??= label(640, 128, (c, w, h) => {
    const finish = c.createLinearGradient(0, 0, 0, h)
    finish.addColorStop(0, '#45271c')
    finish.addColorStop(1, '#271718')
    c.fillStyle = finish
    c.fillRect(0, 0, w, h)
    c.strokeStyle = '#c38b45'
    c.lineWidth = 3
    c.strokeRect(9, 9, w - 18, h - 18)
    c.fillStyle = '#ffe2ac'
    c.font = 'bold 54px sans-serif'
    c.textAlign = 'center'
    c.fillText('KARAK', 161, 83)
    c.font = 'bold 68px sans-serif'
    c.fillText('كرك', 480, 81)
    // Geometric inlay around a steaming tea glass.
    c.translate(320, 64)
    c.lineWidth = 2
    c.save()
    c.rotate(Math.PI / 4)
    c.strokeRect(-33, -33, 66, 66)
    c.restore()
    c.fillStyle = '#e4a753'
    c.beginPath()
    c.moveTo(-15, -5)
    c.lineTo(15, -5)
    c.lineTo(11, 20)
    c.lineTo(-11, 20)
    c.fill()
    c.lineWidth = 3
    c.strokeStyle = '#ffddb0'
    for (const x of [-5, 5]) {
      c.beginPath()
      c.moveTo(x, -11)
      c.bezierCurveTo(x + 8, -17, x - 8, -19, x, -27)
      c.stroke()
    }
  })
  const m = standard({ map: teaSign })
  signUsers++
  m.addEventListener('dispose', function release() {
    m.removeEventListener('dispose', release)
    if (--signUsers === 0) {
      teaSign.dispose()
      teaSign = null
    }
  })
  return m
}
function teastand(ctx) {
  const { body: b, fine, f, cast, metal, add, standard } = ctx
  const top = 1.1
  for (const a of sides)
    for (const s of sides) {
      const x = 1.23 * a,
        z = s * 0.69
      b.rod(
        f(x, f.ground(x, z) - 0.19, z),
        f(x, 2.61 - 0.128 * z, z),
        0.067,
        date,
        9,
        0.052,
        true,
      )
      for (const y of [1.19, 1.273, 2.369, 2.438])
        fine.rod(f(x, y, z), f(x, y + 0.058, z), 0.072, flax, 8)
    }
  // The timber base extends below the sand at each corner even on
  // the uneven edge of a levelling pad.
  let lower = -0.21
  for (const a of sides)
    for (const s of sides)
      lower = Math.min(lower, f.ground(a * 1.24, s * 0.69) - 0.09)
  const mid = (1.05 + lower) * 0.5
  for (let i = 0; i < 22; i++) {
    const x = (i - 10.5) * 0.11
    b.box(
      f,
      x,
      mid,
      0.69,
      0.107,
      1.05 - lower,
      0.05,
      [0x563825, 0x7c5439, 0x714326, 0x805735][i % 4],
    )
  }
  for (const y of [0.15, 1.024]) b.box(f, 0, y, 0.74, 2.51, 0.083, 0.089, date)
  b.box(f, 0, mid, -0.665, 2.42, 1.05 - lower, 0.067, 0x4d3326)
  for (const y of [0.15, 0.974])
    b.box(f, 0, y, -0.727, 2.49, 0.087, 0.064, 0x68432c)
  for (const a of sides) {
    b.box(f, 1.2 * a, mid, 0, 0.112, 1.05 - lower, 1.31, cedar)
    for (const y of [0.15, 0.974]) {
      b.box(f, 1.265 * a, y, 0, 0.052, 0.087, 1.404, date)
    }
    for (let i = -3; i <= 3; i++)
      fine.box(f, 1.259 * a, 0.555, i * 0.17, 0.014, 0.745, 0.014, 0x412817)
    // Palm-wood beams carry the fly and lanterns. Keep the braces
    // behind the opening through which the dallah is seen.
    const end = 0.69 * a
    b.box(f, 0, 2.509 - 0.128 * end, end, 2.93, 0.095, 0.114, date)
    b.rod(f(1.23 * a, 1.879, -0.69), f(1.23 * a, 2.47, 0.21), 0.044, date, 6)
  }
  b.box(f, 0, top, 0, 2.89, 0.108, 1.81, 0x372720)
  b.face(
    f(-1.04, 0.23, 0.728),
    f(1.04, 0.23, 0.728),
    f(1.04, 0.961, 0.728),
    f(-1.04, 0.961, 0.728),
    0xf9ddc3,
    1,
    carpet,
  )
  for (let i = 0; i < 20; i++) {
    const p = (t, z) =>
      f(
        (t - 10) * 0.166,
        2.657 -
          0.128 * z -
          0.087 * Math.sin((Math.PI * t) / 20) +
          0.012 * Math.cos(t * 3.14),
        z,
      )
    b.face(
      p(i, -1),
      p(i, 1.25),
      p(i + 1, 1.25),
      p(i + 1, -1),
      i % 5 ? 0xd3a675 : 0x874029,
    )
    const a = p(i, 1.25),
      c = p(i + 1, 1.25)
    b.face(
      [a[0], a[1] - 0.154, a[2]],
      [c[0], c[1] - 0.154, c[2]],
      c,
      a,
      bone,
      0.92,
      [0.02, 0.084, 0.025, 0.135],
    )
  }
  const board = new Batch()
  for (const s of sides) {
    b.box(f, 0, 2.074, 0.732 * s, 2.54, 0.51, 0.079, 0x43241a)
    for (const y of [1.834, 2.314])
      b.box(f, 0, y, 0.777 * s, 2.54, 0.03, 0.04, bronze)
    if (typeof document !== 'undefined')
      board.face(
        f(-1.217 * s, 1.85, 0.785 * s),
        f(1.217 * s, 1.85, 0.785 * s),
        f(1.217 * s, 2.298, 0.785 * s),
        f(-1.217 * s, 2.298, 0.785 * s),
        0xffffff,
        1,
        [0, 1, 0, 1],
      )
  }
  if (board.ids.length) add(board, shopSign(standard), 'Karak • كرك', true)
  for (const s of sides) {
    b.box(f, 1.39 * s, 2.411, 0.916, 0.067, 0.068, 0.52, cedar)
    lantern(ctx, 1.39 * s, 1.976, 1.1, 2.419)
  }
  // A hammered tray, brass rims and dark tea make the glasses readable
  // against the open desert without adding another transparent material.
  metal.rod(
    f(0.1, 1.154, 0.53),
    f(0.1, 1.171, 0.53),
    0.313,
    bronze,
    18,
    0.324,
    true,
  )
  kettle(ctx, -0.605, 1.154, 0.336, 1.12)
  for (let i = 0; i < 4; i++) {
    const x = 0.405 + i * 0.193,
      y = 1.384 + hash(i) * 0.077
    fine.rod(
      f(x, 1.154, 0.18),
      f(x, y, 0.18),
      0.087,
      i % 2 ? 0x506657 : 0xbf8641,
      12,
      0.087,
      true,
    )
    metal.rod(
      f(x, y, 0.18),
      f(x, y + 0.033, 0.18),
      0.089,
      bronze,
      12,
      0.089,
      true,
    )
    const u = -0.1 + i * 0.129
    fine.rod(f(u, 1.171, 0.54), f(u, 1.301, 0.54), 0.043, bone, 9, 0.054, true)
    metal.rod(f(u, 1.288, 0.54), f(u, 1.3, 0.54), 0.055, gold, 9, 0.055)
    fine.rod(
      f(u, 1.301, 0.54),
      f(u, 1.305, 0.54),
      0.046,
      0x9a5122,
      9,
      0.046,
      true,
    )
  }
  for (let i = -1; i <= 1; i++) {
    cast(i * 0.87, 0, 0.94, 1.15)
    cast(i * 0.92, 0.05, 1.14, 2.61, 2.46)
  }
  // The original map has a low soft contact beside the stall.
  const baseY = f.ground(-1.8, 0.7)
  for (const s of sides) {
    b.box(f, -1.8 + 0.224 * s, baseY + 0.26, 0.7, 0.065, 0.612, 0.51, 0x68432c)
    for (let i = 0; i < 3; i++)
      b.box(
        f,
        -1.8,
        baseY + 0.14 + 0.146 * i,
        0.7 + 0.235 * s,
        0.51,
        0.128,
        0.044,
        0x805337,
      )
  }
  b.box(f, -1.8, baseY + 0.076, 0.7, 0.49, 0.127, 0.44, 0x66442b)
  for (let i = 0; i < 6; i++) {
    const x = -1.92 + (i % 3) * 0.125,
      z = i < 3 ? 0.6 : 0.79
    fine.rod(
      f(x, baseY + 0.12, z),
      f(x, baseY + 0.526, z),
      0.057,
      0x476557,
      8,
      0.061,
      true,
    )
    fine.rod(
      f(x, baseY + 0.52, z),
      f(x, baseY + 0.615, z),
      0.06,
      0x365746,
      8,
      0.023,
      true,
    )
    fine.rod(
      f(x, baseY + 0.612, z),
      f(x, baseY + 0.638, z),
      0.026,
      0xc1995f,
      8,
      0.026,
      true,
    )
  }
  cast(-1.8, 0.7, 0.38, 0.63)
  rug(ctx, -0.14, 1.69, 2.33, 1.13, 0.092)
}

// Hooded peregrines on individual wrapped blocks. The tail continues
// below the perch. Folded wings sit outside the mottled cream breast.
function falcon(ctx, x, z, yaw, size, hood) {
  const { f, body: b, fine, cast } = ctx
  const y = f.ground(x, z)
  const w = (u, v, t) =>
    f(
      x + size * (u * Math.cos(yaw) + t * Math.sin(yaw)),
      y + 1.07 + size * v,
      z + size * (t * Math.cos(yaw) - u * Math.sin(yaw)),
    )
  lathe(
    b,
    f,
    x,
    y - 0.08,
    z,
    [
      [0, 0.29],
      [0.15, 0.265],
      [0.18, 0.21],
      [0.39, 0.104],
      [0.95, 0.074],
      [1.04, 0.205],
      [1.09, 0.208],
    ],
    date,
    12,
  )
  b.rod(f(x, y + 0.973, z), f(x, y + 1.04, z), 0.217, 0x2d5147, 12, 0.217, true)
  for (const s of sides) {
    fine.rod(
      w(s * 0.077, -0.04, 0.028),
      w(s * 0.068, 0.143, -0.009),
      0.018,
      0xb47525,
      6,
    )
    fine.rod(
      w(s * 0.077, -0.025, 0.009),
      w(s * 0.072, -0.03, 0.115),
      0.013,
      0xc8913d,
      5,
    )
  }
  lathe(
    b,
    w,
    0,
    0,
    0,
    [
      [0.08, 0.052, -0.12],
      [0.13, 0.129, -0.074],
      [0.265, 0.16, 0],
      [0.368, 0.14, 0.037],
      [0.447, 0.083, 0.063],
    ],
    0xe1be8f,
    11,
    1.04,
  )
  const hoodColor = hood ? oxblood : 0x423329
  lathe(
    b,
    w,
    0,
    0,
    0,
    [
      [0.355, 0.086, 0.053],
      [0.435, 0.105, 0.071],
      [0.502, 0.097, 0.07],
      [0.556, 0.061, 0.071],
      [0.566, 0.002, 0.068],
    ],
    hoodColor,
    12,
  )
  if (hood)
    for (let i = 0; i < 4; i++)
      fine.rod(
        w(0, 0.557, 0.061),
        w(0.038 * Math.sin(i * 2), 0.611, 0.067 + 0.044 * Math.cos(i * 2)),
        0.008,
        flax,
        4,
      )
  else
    for (const s of sides)
      fine.rod(
        w(s * 0.084, 0.475, 0.118),
        w(s * 0.096, 0.475, 0.124),
        0.019,
        0x14100d,
        8,
        0.013,
        true,
      )
  fine.rod(w(0, 0.446, 0.15), w(0, 0.431, 0.213), 0.038, 0xc19544, 8, 0.018)
  fine.rod(w(0, 0.431, 0.212), w(0, 0.396, 0.203), 0.019, 0x221819, 6, 0.002)
  for (let i = 0; i < 6; i++) {
    const dx = (i - 2.5) * 0.029
    b.rod(
      w(dx, 0.225, -0.11),
      w(dx * 1.32, -0.127, -0.31),
      0.026,
      i % 2 ? 0x705344 : 0x43312a,
      5,
      0.019,
    )
  }
  for (const s of sides)
    for (let i = 0; i < 7; i++) {
      const u = 0.067 + i * 0.014
      b.rod(
        w(u * s, 0.35, 0.063 - i * 0.016),
        w(u * 0.77 * s, -0.035 + i * 0.018, -0.244),
        0.047,
        i % 2 ? 0x493526 : 0x57453b,
        6,
        0.019,
      )
      fine.rod(
        w(0.06 * s, 0.17 + 0.028 * i, 0.097 + 0.013 * Math.sin(i * 0.5)),
        w(0.035 * s, 0.19 + 0.028 * i, 0.12 + 0.037 * Math.sin(i * 0.47)),
        0.012,
        0x6f4a33,
        4,
        0.003,
      )
    }
  cast(x, z, 0.31, 1.53)
}
function falconry(ctx) {
  const { f, body, metal } = ctx
  shelter(ctx, 4.2, 1.91, 2.84, 0.86, 0x4e3830)
  for (let i = 0; i < 4; i++) {
    const x = -3 + 2 * i,
      z = Math.sin(i * 1.7) * 0.35
    falcon(
      ctx,
      x,
      z,
      [0.83, -0.37, 0.12, -1.12][i],
      0.87 + 0.085 * i,
      i === 0 || i === 2,
    )
    const y = f.ground(x, z + 0.74)
    metal.rod(
      f(x, y, z + 0.74),
      f(x, y + 0.153, z + 0.74),
      0.13,
      bronze,
      14,
      0.168,
      true,
    )
  }
  rug(ctx, -1.13, 1.32, 3, 0.85, 0.125)
  for (let i = 0; i < 5; i++)
    body.box(
      f,
      4.93,
      0.27 + i * 0.123,
      1.52,
      0.49,
      0.117,
      0.62,
      i % 2 ? cedar : date,
    )
}
function cameltrack({ body: b, fine, f, cast }) {
  for (const z of [-3.2, 3.2]) {
    for (let j = -11; j <= 11; j++) {
      const x = j * 3,
        y = f.ground(x, z)
      b.rod(f(x, y - 0.22, z), f(x, y + 1.29, z), 0.096, cedar, 7, 0.078, true)
      b.rod(
        f(x, y + 0.88, z),
        f(x, y + 1.09, z),
        0.092,
        j % 2 ? bone : oxblood,
        7,
      )
      cast(x, z, 0.14, 1.23)
      if (j === 11) continue
      for (const h of [1.15, 0.62]) {
        if ((j === -6 || j === 5) && h < 1) continue
        const a = f(x, y + h, z),
          p = f(x + 3, f.ground(x + 3, z) + h, z)
        b.rod(a, p, 0.068, 0x957353, 7, 0.063)
        for (let i = 0; i < 3; i++)
          fine.rod(
            f(x, y + h - 0.08 + i * 0.043, z),
            f(x, y + h - 0.055 + i * 0.043, z),
            0.118,
            flax,
            8,
          )
      }
    }
  }
  for (const s of sides) {
    const z = s * 3.4,
      y = f.ground(-34, z)
    b.rod(f(-34, y - 0.31, z), f(-34, 3.75, z), 0.136, date, 9, 0.111, true)
    cast(-34, z, 0.18, 3.75)
    for (let i = 0; i < 10; i++) {
      const flag = (t, v) =>
        f(
          -34 + 0.11 * Math.sin(t * 0.65),
          3.74 - (0.23 * t) / 10 - v,
          z + s * t * 0.154,
        )
      b.face(
        flag(i, 1),
        flag(i + 1, 1),
        flag(i + 1, 0),
        flag(i, 0),
        bone,
        0.93,
        [0.517 + i * 0.045, 0.562 + i * 0.045, 0.02, 0.48],
      )
    }
  }
  b.box(f, -34, 2.59, 0, 0.28, 0.39, 7.32, date)
  for (let j = -8; j <= 8; j++) {
    b.box(
      f,
      -33.85,
      2.594,
      j * 0.398,
      0.046,
      0.296,
      0.398,
      j % 2 ? bone : oxblood,
    )
    b.box(
      f,
      -34.15,
      2.594,
      j * 0.398,
      0.046,
      0.296,
      0.398,
      j % 2 ? bone : oxblood,
    )
  }
}
export const camps = {
  teastand,
  majlis,
  coffeehearth,
  falconry,
  cameltrack,
  famousdune: summit,
}
