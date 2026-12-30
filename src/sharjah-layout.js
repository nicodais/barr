import { hash, tau } from './expedition-art-mesh.js'

// Preserve the existing fort discovery key. The other two entries append
// to the original route order and use the game's licensed regional views.
export function sharjah(pois, photos) {
  return [
    ...pois.map((p) =>
      p.id === 'falaj'
        ? {
            ...p,
            info: {
              ...p.info,
              title: 'The Buried Falaj',
              ...photos.falaj,
              body: 'Look for a line of stone rims just above the dunes. These shafts gave workers access to a gently sloping underground channel that carried water to the gardens of Mleiha.',
            },
          }
        : p.id !== 'watchtower'
          ? p
          : {
              ...p,
              model: 'mleiha',
              info: {
                ...p.info,
                title: 'Mleiha Fort',
                ...photos.watchtower,
                body: 'Mudbrick walls once enclosed a courtyard here at Mleiha. The low rooms and square towers in this interpretation follow the plan of a desert stronghold.',
              },
            },
    ),
    {
      id: 'almadam',
      name: 'Al Madam · Buried Village',
      x: -520,
      z: 100,
      drift: villageSand,
      radius: 78,
      lines: [],
      info: {
        ...photos.bigred,
        title: 'Al Madam · Buried Village',
        body: 'At the edge of Al Madam, dunes have drifted through the open doors of abandoned houses. Follow the old lane and look for traces of blue paint above the sand.',
        photoAlt: 'The nearby red dunes of Al Badayer in Sharjah.',
      },
    },
    {
      id: 'camelrock',
      name: 'Camel Rock',
      x: -140,
      z: -220,
      radius: 82,
      lines: [],
      info: {
        ...photos.ramp,
        title: 'Camel Rock',
        body: 'Along the limestone ridges of Mleiha, softer beds wear away faster than the ledges above. From the side, one weathered outcrop takes the shape of a resting camel.',
        photoAlt:
          'The nearby Fossil Rock ridge and surrounding sand in Mleiha, Sharjah.',
      },
    },
  ]
}

// Dunes drift across the thresholds, through the open building and
// along the garden walls. These form part of the 2 m heightfield, so
// colour, tyre marks and wheel contact all follow the same slope.
const banks = [
  [-6, 8, 4, 5.6, 1.63, 0.22],
  [-12, 12, 6, 3.9, 0.89, 0.31],
  [-16, 6, 5, 5.5, 1.26, -0.19],
  [-8, -8, 5.1, 7, 1.95, 0.15],
  [-15, -10, 5.4, 5.9, 1.43, 0.19],
  [-10, -13, 6, 3, 0.72, 0.15],
  [6, 2, 4.1, 5, 1.31, 0.11],
  [6, -6, 3.9, 7.2, 0.93, -0.12],
  [6, 10, 3.8, 6.4, 0.75, 0.1],
  [16, 1, 4.8, 5.5, 1.16, -0.22],
  [12, 6, 6, 4.2, 0.94, -0.14],
]
function villageSand(x, z) {
  if (Math.abs(x) <= 2 || Math.abs(z) >= 18) return 0
  let rise = 0
  for (let i = 0; i < banks.length; i++) {
    const b = banks[i],
      dz = z - b[1],
      u = (x - b[0] + b[5] * dz) / b[2],
      v = dz / b[3]
    const t = 1 - u * u - v * v
    if (t > 0) rise = Math.max(rise, b[4] * t * t)
  }
  return rise
}

// Walls, courtyards, rooms and rock contact envelopes in metres. The same
// plan feeds the terrain-fitted art and the fixed Rapier shapes. Leave the
// lane and both courtyard entrances open all the way to the horizon.
const box = (x, z, w, h, d, part) => ({
  kind: 'box',
  part,
  x,
  z,
  y: h * 0.5 - 0.11,
  hx: w * 0.5,
  hy: h * 0.5 + 0.11,
  hz: d * 0.5,
})
function fort() {
  const parts = []
  for (const side of [-1, 1]) {
    parts.push(box(side * 9, 0, 1.34, 3.65, 15.88, 'wall'))
    for (const end of [-1, 1]) {
      parts.push(
        box(side * 9, end * 9, 4.24, end > 0 ? 6.45 : 5.32, 4.24, 'tower'),
      )
      parts.push(
        box(side * 5.23, end * 9, 4.46, end > 0 ? 3.8 : 2.5, 1.42, 'wall'),
      )
    }
    parts.push(box(side * 6.77, 0, 3.34, 1.08, 9.2, 'rooms'))
  }
  return parts
}
function village() {
  return [
    box(-10.8, 7.5, 10.4, 3.62, 8.7, 'house'),
    box(11, 1.8, 10, 3.96, 9.15, 'house'),
    box(-12, -8.7, 9.6, 3.24, 8.2, 'ruin'),
    box(-6.2, -0.84, 0.45, 1.1, 4.75, 'fence'),
    box(6.45, -7.2, 0.46, 1.44, 8.7, 'fence'),
    box(6.45, 10.3, 0.45, 0.91, 7.76, 'fence'),
  ]
}

// A lopsided crest, shoulder, rising neck and projecting cap. Avoid a
// single convex hull spanning the saddles and the eroded front of the ridge.
const spurs = [
  [-11.6, 0.5, 4.7, 3.44, 4.6, 1.8],
  [-6.8, 0, 6.2, 5.15, 9.35, 1.41],
  [-2.1, -0.9, 5.42, 4.56, 12.4, -0.76],
  [2.1, 0.55, 4.86, 3.99, 6.26, -1.69],
  [6.28, 0.2, 3.68, 3.05, 9.08, 2.2],
  [8.16, 0.14, 3.11, 2.48, 10.13, 2.04],
  [12.48, -0.06, 3.52, 2.56, 3.77, -1.7],
  [-4, 4.78, 4.7, 2.67, 3.31, -1.34],
]
export const sectors = 22
export const levels = [
  0, 0.08, 0.22, 0.27, 0.29, 0.43, 0.455, 0.46, 0.62, 0.65, 0.68, 0.79, 0.82,
  0.845, 0.94, 0.985, 1,
]
export function ledge(p, i, j) {
  const t = levels[j],
    a = (tau * i) / sectors,
    id = p.seed * 153 + i,
    stratum = Math.floor((j + (p.seed % 3)) / 3)
  // Fractures follow entire vertical runs. Shorter ledges weather
  // independently so bedding does not form stripes around the hill.
  const fissure = hash(1262 + id) < 0.18 ? 0.17 : 0
  const shelf = (hash(id + 2374 + stratum * 29) - 0.48) * 0.19
  const rad =
    1 -
    0.53 * t -
    0.12 * t ** 6 +
    (0.13 * Math.sin(4 * a + p.seed + t) +
      0.19 * (hash(id) - 0.5) -
      fissure +
      shelf) *
      (1 - 0.41 * t) +
    0.045 * (hash(id + j * 41) - 0.5)
  const lip = p.seed === 5 && t > 0.8 ? (j === 16 ? 0.52 : 0.77) : 0
  const x = p.hx * (rad + lip) * Math.sin(a) + t ** 1.35 * p.lean
  const z = p.hz * rad * Math.cos(a)
  const tilt =
    0.133 * x -
    0.125 * z +
    0.37 * Math.sin(3 * a + p.seed + t * 6) +
    0.39 * (hash(id + 37) - 0.5)
  const y = j === 0 ? -0.68 : t * (p.hy * 2) + tilt * Math.min(1, t * 5)
  return [x, y, z]
}
function ridge() {
  return spurs.map(([x, z, hx, hz, h, lean], seed) => {
    const p = { x, z, y: 0, hx, hz, hy: h / 2, kind: 'box', seed, lean }
    const hull = []
    for (const j of [0, 2, 7, 13, 15])
      for (let i = 0; i < sectors; i += 2) hull.push(...ledge(p, i, j))
    p.hull = new Float32Array(hull)
    return p
  })
}
export function sharjahParts(loc) {
  switch (loc.model || loc.id) {
    case 'camelrock':
      return ridge()
    case 'almadam':
      return village()
    case 'mleiha':
      return fort()
  }
}
