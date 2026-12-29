import * as T from 'three/webgpu'
import { kit, label } from './parts.js'
const black = 0x191b1e,
  metal = 0x676866,
  aluminium = 0xa29f98,
  safety = 0xc74a24,
  carbon = 0x2e3030
const tau = 2 * Math.PI
function stencil() {
  const map = label(512, 512, (c) => {
    c.translate(256, 256)
    for (const word of ['SHAMAL   A/T', 'DESERT   RACE']) {
      c.rotate(-0.69)
      for (let i = 0; i < word.length; i++) {
        c.save()
        c.rotate(0.115 * i)
        c.fillStyle = '#b6ac94'
        c.font = '900 27px Barlow, sans-serif'
        c.textAlign = 'center'
        c.fillText(word[i], 0, -208)
        c.restore()
      }
      c.rotate(Math.PI + 0.69)
    }
  })
  const m = new T.MeshStandardMaterial({
    map,
    alphaTest: 0.34,
    roughness: 0.82,
    side: T.DoubleSide,
  })
  return m
}
function tyre(K, s, mat) {
  const g = new T.RingGeometry(0.282, 0.37, 64)
  // UVs follow the wheel disc, so the type rotates with the tyre.
  g.rotateY((s * Math.PI) / 2)
  K.add(mat, 0xffffff, g, [s * 0.173, 0, 0])
  for (const [r, x] of [
    [0.273, 0.161],
    [0.288, 0.165],
    [0.352, 0.17],
    [0.362, 0.167],
  ]) {
    K.ring('black', 0x303030, [s * x, 0, 0], r, 0.003, [0, Math.PI / 2, 0], 48)
  }
}
function carrier(view, K) {
  const x = -0.034,
    y = 0.449,
    z = -2.592
  const spin = view.wheels[3].userData.spin
  // A matched fifth wheel. It uses the selected tyre and rim but is bolted
  // to the tailgate, outside the wheel suspension hierarchy.
  for (const m of spin.children.slice(0, 2)) {
    const part = m.geometry.clone()
    if (m === spin.children[1]) part.deleteAttribute('color')
    K.add(
      m === spin.children[0] ? 'black' : 'alloy',
      m === spin.children[0] ? 0x282725 : 0x444340,
      part,
      [x, y, z],
      [0, Math.PI / 2, 0],
    )
  }
  K.tube('black', carbon, [x, y, -2.25], [x, y, -2.765], 0.111, 0.081, 24)
  for (const s of [-1, 1]) {
    K.tube(
      'alloy',
      carbon,
      [x + s * 0.39, -0.29, -2.391],
      [x + s * 0.39, 0.023, -2.423],
      0.029,
    )
    K.box(
      'black',
      black,
      [x + s * 0.39, -0.31, -2.391],
      [0.128, 0.084, 0.12],
      0.008,
    )
    K.tube('black', black, [x + s * 0.39, 0.022, -2.419], [x, y, -2.416], 0.032)
  }
  const end = z - 0.172
  K.ring('alloy', 0xb3946f, [x, y, end], 0.208, 0.011, [0, 0, 0], 56)
  K.ring('black', carbon, [x, y, end + 0.009], 0.264, 0.006, [0, 0, 0], 52)
  for (let i = 0; i < 20; i++) {
    const a = (i * tau) / 20,
      X = x + 0.208 * Math.sin(a),
      Y = y + 0.208 * Math.cos(a)
    K.tube(
      'alloy',
      aluminium,
      [X, Y, end],
      [X, Y, end - 0.014],
      0.006,
      0.006,
      6,
    )
  }
  K.tube(
    'alloy',
    black,
    [x, y, end + 0.032],
    [x, y, end - 0.02],
    0.063,
    0.048,
    10,
  )
  K.tube(
    'alloy',
    0xb88853,
    [x, y, end - 0.018],
    [x, y, end - 0.031],
    0.035,
    0.034,
    6,
  )
  const face = new T.RingGeometry(0.285, 0.37, 64)
  face.rotateY(Math.PI)
  K.add(stencil(), 0xffffff, face, [x, y, end - 0.002])
}
function coach(K, pickup, classic) {
  const h = pickup ? 1.073 : 1.02
  const front = pickup ? 0.69 : 0.55,
    back = pickup ? -0.53 : -2.008
  const middle = (front + back) * 0.5
  // Fluted metal roof with steel hard points and captive fasteners.
  for (const x of [-0.47, -0.24, 0, 0.24, 0.47]) {
    K.loft(
      'alloy',
      0x555350,
      [
        [x, h - 0.004, back + 0.105, 0.006, 0.004],
        [x, h + 0.003, back + 0.151, 0.023, 0.012],
        [x, h + 0.003, front - 0.115, 0.023, 0.012],
        [x, h - 0.004, front - 0.063, 0.006, 0.004],
      ],
      'z',
      8,
      0.75,
    )
  }
  for (const s of [-1, 1]) {
    const X = 0.669 * s
    K.box(
      'black',
      black,
      [X, h + 0.038, middle],
      [0.056, 0.037, front - back - 0.04],
      0.013,
    )
    for (const z of [front - 0.15, middle, back + 0.15]) {
      K.box('black', carbon, [X, h + 0.018, z], [0.069, 0.057, 0.133], 0.01)
      K.tube(
        'alloy',
        metal,
        [X, h + 0.044, z],
        [X, h + 0.061, z],
        0.011,
        0.011,
        6,
      )
    }
    // A cylindrical rock slider follows the sill between the two arches.
    K.tube(
      'alloy',
      metal,
      [s * 0.953, -0.454, -0.83],
      [s * 0.953, -0.454, 0.83],
      0.027,
      0.027,
      16,
    )
    for (const z of [-0.72, -0.42, -0.12, 0.18, 0.48, 0.73])
      K.tube(
        'alloy',
        carbon,
        [s * 0.854, -0.454, z],
        [s * 0.952, -0.454, z],
        0.014,
      )
  }
  if (pickup) {
    for (const x of [-0.56, 0.56]) {
      const z = -1.69
      K.box('black', 0x383936, [x, 0.224, z], [0.201, 0.248, 0.37], 0.023)
      K.box('black', 0x232629, [x, 0.354, z], [0.213, 0.04, 0.375], 0.014)
      K.box('alloy', metal, [x, 0.378, z], [0.065, 0.011, 0.183], 0.004)
      for (const a of [-0.12, 0.12])
        K.box('cloth', black, [x, 0.365, z + a], [0.219, 0.032, 0.036], 0.005)
      for (const a of [-0.062, 0.062])
        K.box(
          'alloy',
          aluminium,
          [x + a, 0.337, z - 0.194],
          [0.027, 0.05, 0.014],
          0.005,
        )
    }
  }
  if (classic) {
    // The heritage car has an open roof basket rather than a rally carrier.
    for (const x of [-0.625, 0.625])
      for (const y of [h + 0.104, h + 0.176])
        K.tube('alloy', black, [x, y, -1.865], [x, y, -0.59], 0.019)
    for (let i = 0; i < 8; i++) {
      const z = -1.865 + (i * 1.275) / 7
      K.tube('alloy', carbon, [-0.635, h + 0.1, z], [0.635, h + 0.1, z], 0.018)
      if (i % 2 === 0 || i === 7)
        for (const x of [-0.625, 0.625])
          K.tube('black', black, [x, h + 0.034, z], [x, h + 0.18, z], 0.02)
    }
    for (const z of [-1.865, -0.59])
      K.tube(
        'alloy',
        black,
        [-0.625, h + 0.176, z],
        [0.625, h + 0.176, z],
        0.019,
      )
  }
}
function openWheel(K) {
  // An exposed, finned intercooler and tied diagonal cage members.
  K.box(
    'black',
    black,
    [0, 0.268, -0.823],
    [0.536, 0.313, 0.106],
    0.019,
    [-0.26, 0, 0],
  )
  for (let i = -7; i <= 7; i++)
    K.box(
      'alloy',
      metal,
      [0, 0.267 + i * 0.016, -0.888 - i * 0.0043],
      [0.477, 0.007, 0.018],
    )
  for (const s of [-1, 1]) {
    const x = s * 0.268
    K.tube('alloy', carbon, [x, 0.121, -0.85], [x, 0.407, -0.93], 0.023)
    K.path(
      'black',
      black,
      [
        [x, 0.312, -0.9],
        [s * 0.34, 0.329, -0.942],
        [s * 0.391, 0.294, -1.049],
      ],
      0.027,
    )
    K.tube(
      'alloy',
      metal,
      [s * 0.61, 0.062, -0.56],
      [s * 0.29, 0.644, -0.509],
      0.019,
    )
    K.tube(
      'alloy',
      carbon,
      [s * 0.67, -0.392, 0.514],
      [s * 0.69, -0.368, -0.631],
      0.026,
    )
    for (const z of [-0.55, -0.29, 0.13, 0.45])
      K.tube(
        'alloy',
        aluminium,
        [s * 0.644, -0.39, z],
        [s * 0.686, -0.39, z],
        0.009,
        0.009,
        6,
      )
  }
}
function rallyBike(K) {
  // Twin frame rails with a ribbed cylinder, oil cooler and exhaust header.
  K.box('black', carbon, [0, -0.429, 0.09], [0.246, 0.195, 0.176], 0.026)
  for (let i = 0; i < 8; i++)
    K.box('alloy', metal, [0, -0.473 + i * 0.018, 0.107], [0.266, 0.008, 0.175])
  for (const s of [-1, 1]) {
    K.tube(
      'alloy',
      metal,
      [s * 0.085, -0.615, -0.179],
      [s * 0.099, -0.596, 0.207],
      0.017,
    )
    K.tube(
      'alloy',
      metal,
      [s * 0.099, -0.596, 0.207],
      [s * 0.079, -0.247, 0.394],
      0.017,
    )
    K.box(
      'paint',
      0xd76029,
      [s * 0.126, -0.211, 0.27],
      [0.024, 0.144, 0.244],
      0.012,
      [0.35, 0, 0],
    )
    K.tube(
      'black',
      black,
      [s * 0.13, -0.216, 0.234],
      [s * 0.13, -0.161, 0.331],
      0.007,
    )
  }
  K.path(
    'alloy',
    0x956539,
    [
      [0.1, -0.375, 0.2],
      [0.128, -0.44, 0.233],
      [0.134, -0.581, 0.154],
      [0.12, -0.595, -0.148],
      [0.132, -0.407, -0.315],
      [0.126, -0.204, -0.618],
    ],
    0.016,
  )
  // Vent plates wrap the rider's helmet. Use a hard shell over the gasket.
  for (let j = -2; j <= 2; j++) {
    K.path(
      'black',
      j ? black : safety,
      [
        [0.024 * j, 0.571, -0.155 + 0.004 * j * j],
        [0.026 * j, 0.626, -0.108 + 0.003 * j * j],
        [0.027 * j, 0.654, -0.036],
        [0.026 * j, 0.639, 0.038],
      ],
      0.0065,
    )
  }
}
export function engineering(view, body, K, parts) {
  if (body === 'moto') rallyBike(K)
  else {
    if (body === 'buggy') openWheel(K)
    else coach(K, body === 'pickup', body === 'suhail')
    if (body === 'wagon') carrier(view, K)
    for (const [i, mount] of view.wheels.entries()) {
      const k = kit()
      tyre(k, i % 2 ? 1 : -1, stencil())
      parts.push(...k.finish(mount.userData.spin, 'Dune tyre'))
    }
  }
}
