import { hash, tau } from './expedition-art-mesh.js'
import { Vector3 } from 'three/webgpu'

const ivory = 0xf6e9cf,
  black = 0x211c1b,
  tea = 0x9f5826
const skin = [0xab623c, 0xbc7c56, 0x854b36, 0x965531]
const uniform = {
  coffeehearth: [0x624739, 0xeedfc0],
  falconry: [ivory, 0xcdb684, 0x564837],
  majlis: [ivory, 0xd5c6ac, 0xf5eddb, 0x705141],
  cameltrack: [0x924329, 0x275558],
  fossilbed: [0xd28028, 0xe3b264, 0x3c5660],
  watchtower: [0x58634e, 0x404634, 0x425043, 0x7d7159],
}

// Elliptical sections, with the front of the profile facing the serving
// ledge. A shared ring keeps the lighting continuous over bent fabric.
function profile(b, f, tint, rows, count = 8) {
  let first
  for (const [y, w, d, z, light] of rows) {
    const start = b.xyz.length / 3
    for (let j = 0; j < count; j++) {
      const a = (tau * j) / count
      b.v(f(w * Math.sin(a), y, z + d * Math.cos(a)), tint, light)
      if (first !== undefined) {
        const k = (j + 1) % count
        b.join(first + j, first + k, start + k, start + j)
      }
    }
    first = start
  }
}
function head(b, fine, f, tone, scarf, cloth, style) {
  // Recess the neck and eye line under the brow. Give the jaw and the
  // sun-facing fabric separate profiles instead of a cylindrical head.
  b.rod(f(0, 1.465, 0), f(0, 1.582, 0.018), 0.067, tone, 6, 0.054)
  profile(b, f, tone, [
    [1.533, 0.044, 0.046, 0.05, 0.5],
    [1.594, 0.079, 0.081, 0.028, 0.88],
    [1.655, 0.086, 0.099, 0.019, 1],
    [1.726, 0.079, 0.089, 0.013, 0.63],
  ])
  if (style !== 1)
    profile(fine, f, style === 0 ? 0x352119 : 0x544139, [
      [1.522, 0.034, 0.038, 0.052, 0.61],
      [1.561, 0.07, 0.064, 0.048, 1],
      [1.607, 0.081, 0.068, 0.034, 0.95],
    ])
  // Nose and dark wrap-around sun lenses.
  fine.rod(f(0, 1.612, 0.125), f(0, 1.666, 0.106), 0.015, tone, 5, 0.008, true)
  for (const sign of [-1, 1]) {
    const p = (x, y, z) => f(sign * x, y, z)
    if (style === 2) {
      fine.rod(p(0.012, 1.658, 0.117), p(0.057, 1.662, 0.093), 0.007, black, 4)
      continue
    }
    fine.face(
      p(0, 1.672, 0.122),
      p(0.075, 1.669, 0.084),
      p(0.061, 1.632, 0.102),
      p(0.009, 1.637, 0.123),
      0x19252b,
    )
    fine.rod(p(0.058, 1.663, 0.092), p(0.089, 1.656, 0.013), 0.006, black, 3)
  }
  if (scarf) {
    profile(b, f, ivory, [
      [1.683, 0.113, 0.124, 0.008, 0.62],
      [1.755, 0.113, 0.121, 0.007, 1],
      [1.786, 0.076, 0.093, 0.01, 1],
      [1.798, 0.001, 0.001, 0.013, 1],
    ])
    b.rod(f(0, 1.712, 0.008), f(0, 1.741, 0.008), 0.13, black, 9, 0.126)
    // Fold the ghutra back around the ears, then flare it across the
    // shoulders. Leave the face and the front of the collar open.
    for (const side of [-1, 1]) {
      const p = (x, y, z) => f(side * x, y, z)
      const a = p(0.082, 1.72, 0.075),
        c = p(0.105, 1.73, -0.036)
      const u = p(0.179, 1.446, 0.092),
        v = p(0.189, 1.391, -0.017)
      b.face(a, u, v, c, ivory, 0.83)
      b.face(c, v, p(0, 1.41, -0.15), p(0, 1.735, -0.115), ivory, 0.72)
      fine.face(a, p(0.127, 1.357, 0.116), u, c, ivory, 0.97)
    }
  } else {
    profile(b, f, cloth, [
      [1.67, 0.104, 0.116, 0.009, 0.62],
      [1.75, 0.093, 0.105, 0.01, 1],
      [1.783, 0.057, 0.067, 0.009, 0.95],
      [1.791, 0.001, 0.001, 0.012, 1],
    ])
    b.face(
      f(-0.084, 1.696, 0.058),
      f(-0.093, 1.678, 0.171),
      f(0.093, 1.678, 0.171),
      f(0.084, 1.696, 0.058),
      cloth,
    )
    fine.face(
      f(-0.025, 1.698, 0.126),
      f(0.025, 1.698, 0.126),
      f(0.025, 1.73, 0.121),
      f(-0.025, 1.73, 0.121),
      ivory,
    )
  }
}

// Sweep one continuous tapered sleeve through the elbow. Transport the
// cross section along the bend so a raised arm has no exposed joint.
function fabric(b, joint, elbow, wrist, cloth) {
  const upper = new Vector3().subVectors(elbow, joint).normalize()
  const lower = new Vector3().subVectors(wrist, elbow).normalize()
  const front = new Vector3(0, 0, 1),
    side = new Vector3(),
    p = new Vector3()
  let ring
  for (const [center, axis, r, gain] of [
    [joint, upper, 0.088, 0.81],
    [joint.clone().lerp(elbow, 0.32), upper, 0.099, 1],
    [elbow, upper.clone().add(lower).normalize(), 0.08, 0.89],
    [elbow.clone().lerp(wrist, 0.54), lower, 0.069, 1],
    [wrist, lower, 0.052, 0.8],
  ]) {
    side.crossVectors(front, axis).normalize()
    front.crossVectors(axis, side).normalize()
    const start = b.xyz.length / 3
    for (let j = 0; j < 6; j++) {
      const a = (tau * j) / 6
      p.copy(center)
        .addScaledVector(side, r * Math.cos(a))
        .addScaledVector(front, r * Math.sin(a))
      b.v(p.toArray(), cloth, gain)
      const k = (j + 1) % 6
      if (ring !== undefined) b.join(ring + j, ring + k, start + k, start + j)
    }
    ring = start
  }
  for (let j = 1; j < 5; j++) b.ids.push(ring, ring + j, ring + j + 1)
}

function sleeve(b, fine, f, sign, cloth, tone, wave, receive, fold) {
  const p = (x, y, z) => f(sign * x, y, z)
  const joint = p(0.143, 1.401, 0)
  const elbow = wave ? p(0.389, 1.524, 0.114) : p(0.272, 1.136, 0.108)
  const wrist = wave
    ? p(0.437, 1.807, 0.196)
    : fold
      ? p(0.025, 1.19 + sign * 0.033, 0.218)
      : receive
        ? p(0.18, 1.284, 0.35)
        : p(0.202, 0.93, 0.25)
  const hand = wave
    ? p(0.454, 1.894, 0.211)
    : fold
      ? p(-0.091, 1.202 + sign * 0.033, 0.207)
      : receive
        ? p(0.162, 1.308, 0.454)
        : p(0.171, 0.837, 0.276)
  fabric(
    b,
    new Vector3(...joint),
    new Vector3(...elbow),
    new Vector3(...wrist),
    cloth,
  )
  b.rod(wrist, hand, 0.034, tone, 5, wave ? 0.043 : 0.035, !wave)
  if (wave) {
    b.rod(hand, p(0.473, 1.966, 0.23), 0.043, tone, 5, 0.024, true)
    fine.rod(
      p(0.428, 1.837, 0.2),
      p(0.383, 1.882, 0.229),
      0.019,
      tone,
      4,
      0.012,
      true,
    )
  }
  if (receive) {
    fine.rod(
      p(0.136, 1.256, 0.447),
      p(0.136, 1.374, 0.447),
      0.034,
      ivory,
      7,
      0.045,
      true,
    )
    fine.rod(
      p(0.136, 1.373, 0.447),
      p(0.136, 1.376, 0.447),
      0.039,
      tea,
      7,
      0.039,
      true,
    )
  }
}

// Static customers baked into the station's existing world-space batches.
// A 1.78 m figure is varied in height, stance, clothes and arm pose.
export function customersAt(id, s, b, fine, at, cast) {
  const crew = uniform[id]
  const local = id === 'majlis' || id === 'falconry' || id === 'coffeehearth'
  for (let i = 0; i < s.count; i++) {
    const rnd = (k) => hash(s.seed + i * 397 + k)
    const x = (i - (s.count - 1) * 0.5) * 0.858 + 0.094 * (rnd(7) - 0.5)
    const z = 0.31 * rnd(25) - 0.124
    const y = at.ground(x, z)
    const turn = 0.43 * (rnd(9) - 0.5) - 0.11 * x,
      cs = Math.cos(turn),
      sn = Math.sin(turn)
    const h = 0.93 + 0.105 * rnd(3)
    const f = (u, v, w) =>
      at(x + cs * u + sn * w, y + h * v, z + cs * w - sn * u)
    const cloth = crew[i],
      tone = skin[Math.floor(rnd(17) * skin.length)]
    const waving = i === 0 ? -1 : 0
    const fold = i > 1 && (i === 2 || id === 'watchtower')
    cast(x, z, 0.28, 1.8 * h, 0, 0.82, 0.16)
    for (const sign of [-1, 1]) {
      const u = sign * 0.126
      const ankle = at.ground(x + cs * u, z - sn * u)
      b.rod(
        at(x + cs * u, ankle - 0.041, z - sn * u),
        f(sign * 0.1, 0.892, 0),
        0.069,
        black,
        5,
        0.1,
      )
      sleeve(
        b,
        fine,
        f,
        sign,
        cloth,
        tone,
        waving === sign,
        !waving && !fold && sign === (i === 1 ? 1 : -1),
        fold,
      )
    }
    profile(b, f, cloth, [
      [
        local ? 0.083 : 0.787,
        local ? 0.25 : 0.182,
        local ? 0.192 : 0.141,
        0,
        0.53,
      ],
      [0.91, 0.175, 0.145, 0, 0.88],
      [1.13, 0.166, 0.122, 0, 0.86],
      [1.384, 0.222, 0.135, 0, 1],
      [1.454, 0.212, 0.106, 0, 0.94],
      [1.504, 0.066, 0.068, 0, 0.62],
    ])
    head(b, fine, f, tone, local, cloth, i % 3)
    if (local) {
      fine.rod(
        f(0, 1.488, 0.072),
        f(0, 1.282, 0.144),
        0.009,
        0xc59c61,
        4,
        0.014,
      )
    } else {
      for (const sign of [-1, 1])
        fine.face(
          f(0.09 * sign, 1.058, 0.116),
          f(0.136 * sign, 1.058, 0.085),
          f(0.164 * sign, 1.428, 0.084),
          f(0.113 * sign, 1.428, 0.121),
          0xdecda1,
        )
    }
  }
}
