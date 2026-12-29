import { prepareVehicle } from './road-wheels.js'
import { bake } from './occlusion.js'
import { engineering } from './detail.js'
import * as T from 'three/webgpu'
import { kit, v } from './parts.js'
import { graphic, applyGraphics } from './graphics.js'

const sides = [-1, 1],
  black = 0x19191b,
  trim = 0x25272b,
  carbon = 0x353638,
  silver = 0xb7b5ad,
  alloy = 0x68676a,
  red = 0xb6220b,
  orange = 0xee5019,
  ivory = 0xeae4da,
  bronze = 0xb68b54
const ids = { wagon: '27', pickup: '54', buggy: '82', moto: '11', suhail: '32' }
const pi = Math.PI,
  half = pi / 2
function decal(K, type, id, p, w, h, tilt = 0, back = false) {
  const g = new T.PlaneGeometry(w, h)
  if (back) g.rotateY(pi)
  K.add(graphic(type, id), 0xffffff, g, p, [tilt, 0, 0])
}
function lampArray(K, x, y, z, w, count, reverse = false) {
  const dir = reverse ? -1 : 1
  K.box('black', black, [x, y, z], [w + 0.041, 0.082, 0.081], 0.018)
  for (let i = 0; i < count; i++) {
    const a = x + w * ((i + 0.5) / count - 0.5)
    K.box(
      'alloy',
      silver,
      [a, y, z + dir * 0.039],
      [w / count - 0.008, 0.058, 0.011],
      0.004,
    )
    K.box(
      reverse ? 'red' : 'lens',
      reverse ? 0xe62b14 : 0xeee6d8,
      [a, y, z + dir * 0.046],
      [w / count - 0.017, 0.036, 0.013],
      0.006,
    )
  }
}
// Fixed caliper straddles the disc. Keep the swept spoke path clear,
// including with the buggy's narrower rolling radius.
function wheels(view, body, parts) {
  if (body === 'moto') return
  for (const [j, mount] of view.wheels.entries()) {
    const k = kit()
    const side = j % 2 ? 1 : -1,
      end = j < 2 ? -1 : 1
    const reach = (body === 'buggy' ? 0.129 : 0.136) * end
    const top = body === 'buggy' ? 0.163 : 0.172
    k.box('black', carbon, [0, 0.033, top * end], [0.097, 0.101, 0.019], 0.007)
    for (const sign of [-1, 1]) {
      k.box(
        'paint',
        red,
        [sign * 0.041, 0.026, reach],
        [0.037, 0.122, 0.053],
        0.015,
      )
      k.box(
        'alloy',
        trim,
        [sign * 0.059, 0.026, reach],
        [0.006, 0.058, 0.014],
        0.003,
      )
    }
    k.box('alloy', silver, [side * 0.062, 0.035, reach], [0.003, 0.024, 0.004])
    parts.push(...k.finish(mount, 'Brake caliper'))
  }
}
function scoop(K, z, y) {
  K.loft(
    'black',
    carbon,
    [
      [0, y, z - 0.49, 0.22, 0.008],
      [0, y + 0.026, z - 0.31, 0.315, 0.037],
      [0, y + 0.057, z - 0.135, 0.345, 0.062],
      [0, y + 0.062, z + 0.11, 0.362, 0.074],
      [0, y + 0.07, z + 0.151, 0.355, 0.06],
    ],
    'z',
    28,
    0.42,
  )
  K.box(
    'black',
    0x0e0f10,
    [0, y + 0.071, z + 0.151],
    [0.633, 0.08, 0.017],
    0.008,
  )
  for (let i = -3; i <= 3; i++)
    K.box('alloy', alloy, [i * 0.08, y + 0.07, z + 0.162], [0.006, 0.067, 0.01])
}
function skid(K, tail, pickup) {
  const sign = tail ? -1 : 1
  const z = tail ? (pickup ? -2.631 : -2.466) : pickup ? 2.484 : 2.409
  K.box(
    'alloy',
    0x545357,
    [0, -0.535, z - sign * 0.046],
    [1.085, 0.123, 0.086],
    0.021,
    [sign * 0.21, 0, 0],
  )
  for (let i = -3; i <= 3; i++)
    K.box(
      'black',
      black,
      [i * 0.114, -0.536, z + 0.006 * sign],
      [0.078, 0.025, 0.006],
      0.003,
      [0, 0, -0.15],
    )
  for (const side of sides) {
    const x = side * 0.475
    K.box(
      'alloy',
      0x39393a,
      [x, -0.515, z - 0.045 * sign],
      [0.129, 0.117, 0.118],
      0.015,
    )
    K.tube(
      'alloy',
      silver,
      [x - 0.079, -0.5, z + 0.012 * sign],
      [x + 0.079, -0.5, z + 0.012 * sign],
      0.013,
      0.013,
      8,
    )
    K.ring(
      'paint',
      red,
      [x, -0.557, z + 0.019 * sign],
      0.05,
      0.013,
      [0.25 * sign, 0, 0],
      18,
    )
    if (tail) {
      const p = side * 0.596
      K.tube(
        'alloy',
        silver,
        [p, -0.569, z + 0.016],
        [p, -0.557, z + 0.277],
        0.047,
        0.041,
        18,
      )
      K.tube(
        'black',
        0x0a0a0a,
        [p, -0.569, z + 0.013],
        [p, -0.569, z + 0.018],
        0.039,
        0.039,
        20,
      )
    }
  }
}
function pickupBed(K) {
  // Shock hoop and diagonal load braces sit inside the open bed.
  for (const s of sides) {
    K.tube(
      'alloy',
      carbon,
      [s * 0.676, -0.016, -1.012],
      [s * 0.548, 0.875, -0.987],
      0.044,
    )
    K.tube(
      'alloy',
      carbon,
      [s * 0.548, 0.875, -0.987],
      [s * 0.68, 0.284, -2.23],
      0.042,
    )
    K.tube(
      'alloy',
      alloy,
      [s * 0.559, 0.796, -1.082],
      [-s * 0.63, 0.103, -1.037],
      0.024,
    )
    K.box(
      'black',
      black,
      [s * 0.672, 0.179, -2.22],
      [0.103, 0.285, 0.135],
      0.017,
    )
    K.tube(
      'alloy',
      alloy,
      [s * 0.56, 0.62, -1.52],
      [s * 0.608, 0.637, -1.52],
      0.037,
    )
    K.tube(
      'alloy',
      silver,
      [s * 0.635, 0.125, -1.59],
      [s * 0.56, 0.633, -1.52],
      0.052,
    )
    K.tube(
      'alloy',
      orange,
      [s * 0.58, 0.462, -1.54],
      [s * 0.56, 0.613, -1.52],
      0.061,
    )
    K.tube(
      'alloy',
      black,
      [s * 0.634, 0.147, -1.59],
      [s * 0.59, 0.388, -1.557],
      0.067,
    )
  }
  K.tube(
    'alloy',
    carbon,
    [-0.565, 0.875, -0.987],
    [0.565, 0.875, -0.987],
    0.044,
  )
  lampArray(K, 0, 0.856, -1.008, 0.48, 8, true)
  // Horizontal spare on a custom carrier, with the tread built around the cylinder.
  const P = [0, 0.153, -1.68]
  K.tube('black', black, [0, 0.012, P[2]], [0, 0.29, P[2]], 0.416, 0.416, 52)
  K.ring('black', trim, [0, 0.282, P[2]], 0.342, 0.048, [half, 0, 0], 52)
  K.tube(
    'alloy',
    0x4a4440,
    [0, 0.286, P[2]],
    [0, 0.303, P[2]],
    0.234,
    0.231,
    48,
  )
  K.ring('alloy', bronze, [0, 0.308, P[2]], 0.216, 0.019, [half, 0, 0], 40)
  for (let j = 0; j < 40; j++) {
    const u = (j * pi) / 20
    K.box(
      'black',
      trim,
      [0.419 * Math.sin(u), 0.152, P[2] + 0.419 * Math.cos(u)],
      [0.05, 0.266, 0.035],
      0,
      [0, u, 0.12],
    )
    if (j % 4 === 0)
      K.box(
        'alloy',
        black,
        [0.141 * Math.sin(u), 0.305, P[2] + 0.141 * Math.cos(u)],
        [0.053, 0.014, 0.094],
        0.004,
        [0, u, 0],
      )
  }
  for (const s of sides)
    for (const t of sides) {
      const a = [s * 0.343, 0.342, P[2] + t * 0.25],
        b = [s * 0.685, 0.184, P[2] + t * 0.47]
      K.tube('cloth', orange, [0, 0.34, P[2]], a, 0.027, 0.027, 6)
      K.tube('cloth', orange, a, b, 0.027, 0.027, 6)
    }
  K.tube('alloy', silver, [0, 0.338, P[2]], [0, 0.374, P[2]], 0.066, 0.066, 6)
}
function trucks(K, pickup, id) {
  const h = pickup ? 1.073 : 1.02,
    front = pickup ? 0.723 : 0.572,
    tail = pickup ? -2.485 : -2.32,
    waist = pickup ? 0.387 : 0.313
  // Continuous carbon lip with a recessed rear light and tapered underwing.
  if (!pickup) {
    K.loft(
      'alloy',
      carbon,
      [
        [0, 0.991, -2.329, 0.765, 0.016],
        [0, 0.996, -2.256, 0.78, 0.032],
        [0, 0.997, -2.115, 0.754, 0.026],
        [0, 1.002, -1.981, 0.716, 0.014],
      ],
      'z',
      28,
      0.38,
    )
    for (const s of sides)
      K.box(
        'black',
        trim,
        [s * 0.673, 0.97, -2.191],
        [0.058, 0.073, 0.174],
        0.016,
      )
    K.box('red', 0xb72a0e, [0, 0.962, -2.28], [0.486, 0.027, 0.05], 0.012)
    // Rear rubber seals, carbon wiper and glass-fitted race film.
    K.path(
      'black',
      black,
      [
        [0.266, 0.394, -2.258],
        [0.039, 0.401, -2.257],
        [-0.205, 0.41, -2.247],
      ],
      0.012,
    )
    K.tube(
      'black',
      trim,
      [0.298, 0.384, -2.238],
      [0.032, 0.406, -2.26],
      0.019,
      0.009,
    )
    K.box('black', carbon, [0.293, 0.381, -2.237], [0.09, 0.036, 0.036], 0.016)
  } else pickupBed(K)
  const rise = pickup ? 0.116 : 0.186,
    base = pickup ? -0.753 : -2.245
  const glass = (frontPane) => {
    const g = new T.PlaneGeometry(1.34, 0.458, 18, 6)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) * (frontPane ? 1 : -1),
        t = 0.514 + p.getY(i) / 0.62
      const curve =
        1 - (x / (0.867 - 0.104 * t + 0.012 * Math.sin(t * pi) - 0.111)) ** 2
      const z = frontPane
        ? (pickup ? 1.29 : 1.15) -
          (pickup ? 0.567 : 0.578) * t +
          0.046 * curve +
          0.005
        : base + rise * t - 0.024 * curve - 0.005
      p.setXYZ(
        i,
        x,
        waist - 0.007 + t * ((pickup ? 0.979 : 0.926) - waist + 0.007),
        z,
      )
    }
    g.computeVertexNormals()
    K.add(graphic(frontPane ? 'windscreen' : 'rear', id), 0xffffff, g)
  }
  glass(true)
  glass(false)
  // Low roof pod. Mounts attach to the steel rails, not the glazing.
  scoop(K, pickup ? 0.162 : -0.075, h)
  const center = pickup ? 0.49 : 0.301
  for (const s of sides) {
    K.box(
      'alloy',
      trim,
      [s * 0.53, h + 0.036, center],
      [0.067, 0.098, 0.145],
      0.017,
    )
    K.tube(
      'alloy',
      silver,
      [s * 0.537, h + 0.086, center],
      [s * 0.537, h + 0.087, center + 0.052],
      0.014,
      0.014,
      6,
    )
    K.box(
      'black',
      trim,
      [s * 0.998, -0.47, -0.011],
      [0.119, 0.067, 1.69],
      0.024,
    )
    for (let i = 0; i < 13; i++)
      K.box(
        'alloy',
        alloy,
        [s * 1.029, -0.438, -0.755 + i * 0.124],
        [0.05, 0.009, 0.058],
        0.004,
      )
    for (const axle of [-1.45, 1.45]) {
      const z = axle - 0.542
      K.box(
        'black',
        black,
        [s * 0.823, -0.616, z],
        [0.342, 0.304, 0.022],
        0.008,
        [0.135, 0, 0],
      )
      decal(
        K,
        'mud',
        id,
        [s * 0.823, -0.698, z - 0.027],
        0.32,
        0.103,
        0.135,
        true,
      )
      K.box('alloy', alloy, [s * 0.831, -0.514, z], [0.314, 0.048, 0.027])
      for (const u of [-0.099, 0, 0.099])
        K.tube(
          'alloy',
          silver,
          [s * 0.831 + u, -0.518, z - 0.02],
          [s * 0.831 + u, -0.518, z + 0.02],
          0.007,
          0.007,
          6,
        )
    }
    // Hood heat extractors follow the slope towards the grille.
    const y = pickup ? 0.405 : 0.324,
      z = pickup ? 1.749 : 1.627
    K.box(
      'black',
      black,
      [s * 0.474, y, z],
      [0.252, 0.038, 0.474],
      0.018,
      [0.116, 0, 0],
    )
    for (let i = 0; i < 7; i++)
      K.box(
        'alloy',
        carbon,
        [s * 0.474, y + 0.024 + 0.0036 * (3 - i), z - 0.168 + i * 0.056],
        [0.216, 0.018, 0.042],
        0.006,
        [0.32, 0, 0],
      )
  }
  lampArray(K, 0, h + 0.105, center, 1.17, 16)
  // Keep the standard plate and light units unobstructed.
  decal(K, 'tail', id, [0, waist - 0.162, tail - 0.086], 0.602, 0.086, 0, true)
  for (const s of sides) {
    K.box(
      'black',
      trim,
      [s * 0.561, waist - 0.425, tail - 0.045],
      [0.152, 0.062, 0.019],
      0.008,
    )
    for (let i = 0; i < 3; i++)
      K.box(
        'alloy',
        i === 0 ? red : silver,
        [s * 0.56 + 0.035 * (i - 1), waist - 0.425, tail - 0.056],
        [0.024, 0.038, 0.007],
        0,
        [0, 0, -0.33],
      )
    K.box(
      'black',
      black,
      [s * 0.585, -0.422, tail - 0.119],
      [0.055, 0.137, 0.042],
      0.015,
    )
  }
  skid(K, true, pickup)
  skid(K, false, pickup)
}
function racewear(K, bike, id) {
  const x = bike ? 0 : 0.293,
    head = bike ? 0.505 : 0.492,
    z = bike ? -0.02 : -0.16
  // Sculpted composite helmet shell, gasket, visor vents and peak.
  const row = (h, d, w, t) => [x, head + h, z + d, w, t]
  K.loft(
    'paint',
    ivory,
    [
      row(-0.117, -0.023, 0.107, 0.114),
      row(-0.066, -0.005, 0.145, 0.154),
      row(0.008, 0, 0.15, 0.16),
      row(0.086, 0.002, 0.144, 0.151),
      row(0.126, 0.003, 0.115, 0.123),
      row(0.157, 0.005, 0.071, 0.084),
      row(0.167, 0.01, 0.031, 0.038),
    ],
    'y',
    28,
    0.9,
  )
  K.loft(
    'alloy',
    0x223344,
    [
      row(-0.04, 0.088, 0.145, 0.114),
      row(0.005, 0.092, 0.157, 0.13),
      row(0.056, 0.086, 0.148, 0.116),
    ],
    'y',
    28,
    0.78,
  )
  K.loft(
    'black',
    carbon,
    [
      row(-0.006, -0.017, 0.151, 0.156),
      row(0.025, -0.017, 0.154, 0.157),
      row(0.039, -0.018, 0.149, 0.15),
    ],
    'y',
    28,
    0.84,
  )
  if (bike) {
    K.loft(
      'paint',
      carbon,
      [
        [0, 0.578, 0.018, 0.147, 0.098],
        [0, 0.607, 0.077, 0.16, 0.138],
        [0, 0.619, 0.025, 0.158, 0.094],
      ],
      'y',
      24,
      0.69,
    )
    K.loft(
      'paint',
      ivory,
      [
        [0, 0.605, 0.06, 0.149, 0.089],
        [0, 0.619, 0.052, 0.151, 0.08],
        [0, 0.639, 0.027, 0.12, 0.052],
      ],
      'y',
      20,
      0.64,
    )
    K.box(
      'black',
      black,
      [0, 0.489, -0.213],
      [0.109, 0.034, 0.004],
      0.002,
      [0.31, 0, 0],
    )
  }
  for (const s of sides) {
    K.ellipsoid(
      'paint',
      orange,
      [x + s * 0.082, head + 0.107, z - 0.08],
      [0.032, 0.039, 0.055],
      -0.59,
    )
    K.tube(
      'alloy',
      silver,
      [x + s * 0.139, head + 0.055, z + 0.067],
      [x + s * 0.157, head + 0.055, z + 0.067],
      0.014,
      0.014,
      8,
    )
    K.ellipsoid(
      'black',
      black,
      [x + s * 0.053, head + 0.143, z - 0.051],
      [0.023, 0.014, 0.048],
      0.35,
    )
  }
  if (bike) {
    // Boot buckles, articulated shin guards and technical elbow pads.
    for (const s of sides) {
      K.loft(
        'cloth',
        ivory,
        [
          [s * 0.203, -0.64, -0.159, 0.066, 0.089],
          [s * 0.204, -0.566, -0.135, 0.077, 0.104],
          [s * 0.198, -0.43, -0.062, 0.083, 0.09],
          [s * 0.19, -0.312, 0.069, 0.084, 0.081],
        ],
        'y',
        16,
        0.7,
      )
      K.ellipsoid(
        'black',
        trim,
        [s * 0.205, -0.636, -0.14],
        [0.075, 0.035, 0.153],
        -0.1,
      )
      K.box(
        'black',
        black,
        [s * 0.206, -0.641, -0.123],
        [0.143, 0.035, 0.277],
        0.017,
      )
      K.ellipsoid(
        'black',
        carbon,
        [s * 0.19, -0.237, 0.159],
        [0.084, 0.096, 0.062],
        0.08,
      )
      for (let i = 0; i < 3; i++) {
        K.box(
          'black',
          carbon,
          [s * 0.265, -0.536 + i * 0.079, -0.108 + i * 0.067],
          [0.025, 0.037, 0.182],
          0.009,
          [-0.17, 0, 0],
        )
        K.box(
          'alloy',
          silver,
          [s * 0.28, -0.539 + i * 0.079, -0.125 + i * 0.067],
          [0.013, 0.025, 0.044],
          0.005,
        )
      }
      K.ellipsoid(
        'cloth',
        0x333539,
        [s * 0.147, -0.159, -0.024],
        [0.107, 0.111, 0.214],
        0.52,
      )
      K.ellipsoid(
        'cloth',
        orange,
        [s * 0.199, -0.165, -0.016],
        [0.059, 0.068, 0.146],
        0.51,
      )
      for (let i = 0; i < 3; i++)
        K.ellipsoid(
          'black',
          0x292929,
          [s * 0.225, -0.204 + i * 0.02, 0.098 - i * 0.034],
          [0.041, 0.019, 0.024],
          0.57,
        )
      K.ellipsoid(
        'black',
        carbon,
        [s * 0.318, 0.168, 0.035],
        [0.061, 0.062, 0.075],
        0.1,
      )
      K.ellipsoid(
        'cloth',
        0x414246,
        [s * 0.19, 0.291, -0.123],
        [0.103, 0.091, 0.099],
        0.29,
      )
      K.tube(
        'cloth',
        0x373a40,
        [s * 0.192, 0.29, -0.105],
        [s * 0.315, 0.176, 0.052],
        0.092,
        0.068,
        16,
      )
      for (let j = 0; j < 4; j++)
        K.tube(
          'cloth',
          j < 2 ? orange : 0x393a3b,
          [s * (0.226 + j * 0.02), 0.264 - 0.018 * j, -0.065 + 0.027 * j],
          [s * (0.246 + j * 0.02), 0.246 - 0.018 * j, -0.038 + 0.027 * j],
          0.09 - j * 0.005,
          0.088 - j * 0.005,
        )
      K.ellipsoid(
        'paint',
        ivory,
        [s * 0.196, 0.336, -0.125],
        [0.083, 0.058, 0.091],
        0.29,
      )
      K.tube(
        'cloth',
        0x3e3e3e,
        [s * 0.318, 0.173, 0.071],
        [s * 0.307, 0.191, 0.259],
        0.069,
        0.048,
        16,
      )
      K.tube(
        'cloth',
        ivory,
        [s * 0.313, 0.182, 0.14],
        [s * 0.307, 0.191, 0.237],
        0.065,
        0.056,
        16,
      )
      K.tube(
        'cloth',
        red,
        [s * 0.316, 0.175, 0.114],
        [s * 0.313, 0.183, 0.141],
        0.067,
        0.065,
        16,
      )
      K.ellipsoid(
        'paint',
        red,
        [s * 0.309, 0.199, 0.316],
        [0.058, 0.048, 0.056],
        0.17,
      )
    }
    K.loft(
      'cloth',
      0x38373a,
      [
        [0, -0.053, -0.243, 0.153, 0.136],
        [0, 0.038, -0.229, 0.159, 0.129],
        [0, 0.155, -0.18, 0.197, 0.159],
        [0, 0.285, -0.13, 0.213, 0.156],
        [0, 0.343, -0.112, 0.176, 0.117],
        [0, 0.39, -0.09, 0.112, 0.083],
      ],
      'y',
      24,
      0.73,
    )
    K.box(
      'black',
      black,
      [0, 0.193, -0.326],
      [0.257, 0.315, 0.067],
      0.028,
      [0.36, 0, 0],
    )
    decal(K, 'number', id, [0, 0.207, -0.362], 0.228, 0.145, 0.36, true)
    for (const s of sides)
      K.path(
        'paint',
        orange,
        [
          [0.09 * s, 0.011, -0.39],
          [0.13 * s, 0.156, -0.35],
          [0.13 * s, 0.33, -0.283],
          [0.128 * s, 0.372, -0.148],
        ],
        0.017,
      )
    for (let i = 0; i < 4; i++)
      K.box(
        'alloy',
        alloy,
        [0, 0.04 + i * 0.022, -0.422 + i * 0.008],
        [0.181, 0.009, 0.014],
        0,
        [0.37, 0, 0],
      )
  }
}
function buggy(K, id) {
  racewear(K, false, id)
  // Rear-mounted intake canisters, dust covers and suspension reservoir.
  for (const s of sides) {
    const x = 0.41 * s
    K.tube(
      'black',
      trim,
      [x, 0.222, -1.184],
      [x, 0.42, -0.783],
      0.103,
      0.103,
      22,
    )
    for (let i = 0; i < 5; i++)
      K.tube(
        'alloy',
        i === 0 ? orange : alloy,
        [x, 0.222 + i * 0.041, -1.184 + i * 0.084],
        [x, 0.23 + i * 0.041, -1.169 + i * 0.084],
        0.108,
        0.108,
        22,
      )
    K.tube(
      'alloy',
      carbon,
      [x, 0.213, -1.202],
      [x, 0.22, -1.184],
      0.087,
      0.087,
      22,
    )
    K.tube(
      'alloy',
      black,
      [x, 0.212, -1.21],
      [x, 0.215, -1.201],
      0.068,
      0.068,
      22,
    )
    K.tube(
      'alloy',
      trim,
      [s * 0.565, 0.213, -0.918],
      [s * 0.483, 0.44, -0.848],
      0.022,
    )
    K.tube(
      'alloy',
      orange,
      [s * 0.48, 0.185, -1.302],
      [s * 0.486, 0.447, -1.365],
      0.022,
    )
    K.box(
      'paint',
      red,
      [s * 0.641, 0.462, -1.39],
      [0.021, 0.128, 0.232],
      0.009,
      [0.18, 0, 0],
    )
    K.tube(
      'alloy',
      silver,
      [s * 0.254, -0.283, -1.575],
      [s * 0.254, -0.308, -1.334],
      0.059,
      0.052,
      24,
    )
    K.tube(
      'black',
      black,
      [s * 0.254, -0.282, -1.579],
      [s * 0.254, -0.282, -1.575],
      0.047,
      0.048,
      24,
    )
    // Window safety net has a fixed outline. Its outer frame follows the roll cage.
    K.tube(
      'black',
      black,
      [s * 0.591, 0.147, -0.619],
      [s * 0.591, 0.147, 0.354],
      0.019,
    )
    for (let i = 0; i < 6; i++) {
      let z = -0.501 + 0.139 * i
      K.box(
        'cloth',
        black,
        [s * 0.587, 0.344, z],
        [0.012, 0.394, 0.016],
        0,
        [-0.09, 0, 0],
      )
    }
    for (let i = 0; i < 4; i++)
      K.box(
        'cloth',
        black,
        [s * 0.584, 0.206 + i * 0.104, -0.139],
        [0.014, 0.016, 0.816],
      )
    K.tube(
      'cloth',
      orange,
      [s * 0.578, 0.551, -0.588],
      [s * 0.575, 0.551, 0.289],
      0.015,
    )
  }
  for (const s of sides) {
    const plate = new T.PlaneGeometry(0.375, 0.157)
    plate.rotateY(s * half)
    K.add(
      graphic('number', id),
      0xffffff,
      plate,
      [s * 0.69, -0.192, 0.109],
      [-0.085, 0, 0],
    )
  }
  K.loft(
    'black',
    carbon,
    [
      [0, 0.501, -1.505, 0.645, 0.017],
      [0, 0.459, -1.413, 0.642, 0.032],
      [0, 0.448, -1.268, 0.639, 0.015],
    ],
    'z',
    24,
    0.43,
  )
  lampArray(K, 0, 0.775, 0.374, 0.788, 10)
  decal(K, 'number', id, [0, -0.174, -1.522], 0.322, 0.15, 0, true)
  K.box('alloy', alloy, [0, -0.428, -1.448], [0.53, 0.06, 0.164], 0.019)
}
function trailBike(K, id) {
  racewear(K, true, id)
  for (const s of sides) {
    K.loft(
      'paint',
      carbon,
      [
        [s * 0.081, -0.147, -0.71, 0.013, 0.011],
        [s * 0.102, -0.163, -0.555, 0.028, 0.064],
        [s * 0.105, -0.2, -0.362, 0.025, 0.08],
        [s * 0.091, -0.219, -0.292, 0.018, 0.035],
      ],
      'z',
      16,
      0.55,
    )
    const geo = new T.PlaneGeometry(0.202, 0.09)
    geo.rotateY(s * half)
    K.add(
      graphic('number', id),
      0xffffff,
      geo,
      [s * 0.133, -0.178, -0.459],
      [0.167, 0, 0],
    )
  }
  K.box('black', black, [0, -0.151, -0.892], [0.173, 0.034, 0.132], 0.016)
  K.box('red', red, [0, -0.15, -0.96], [0.143, 0.022, 0.025], 0.009)
  K.loft(
    'paint',
    orange,
    [
      [0, -0.224, 0.248, 0.084, 0.03],
      [0, -0.192, 0.368, 0.136, 0.071],
      [0, -0.134, 0.489, 0.084, 0.054],
    ],
    'z',
    18,
    0.48,
  )
  K.tube(
    'black',
    trim,
    [0.154, -0.179, -0.873],
    [0.154, -0.173, -0.783],
    0.031,
    0.03,
    18,
  )
}
export function customise(view, settings) {
  const body = settings.body,
    id = ids[body],
    parts = [],
    K = kit()
  const frame = view.root.children[0].children[0]
  if (body === 'wagon' || body === 'pickup' || body === 'suhail') {
    const selected = frame.children.find(
      (o) =>
        o.isMesh &&
        o.material.customProgramCacheKey().startsWith('shamal-rally-v1'),
    )
    if (selected) applyGraphics(view, selected.material, body, id)
    trucks(K, body === 'pickup', id)
  } else if (body === 'moto') trailBike(K, id)
  else buggy(K, id)
  engineering(view, body, K, parts)
  parts.push(...K.finish(frame, 'Shamal ' + id))
  wheels(view, body, parts)
  bake(frame, body)
  prepareVehicle(view, settings)
  const dispose = view.dispose
  view.dispose = () => {
    for (const mesh of parts) {
      mesh.geometry.dispose()
      mesh.material.map?.dispose()
      mesh.material.dispose()
    }
    dispose.call(view)
  }
  return view
}
