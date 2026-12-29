import * as T from 'three/webgpu'
import { seatScatter } from './footing.js'
import { kit } from './parts.js'

// Keep the simulation's streaming cells and its density/eviction rules. The
// older layer was still placing solid-colour spheres and cones among scans.
export function replaceScatter(g, lib) {
  for (const [key, id, width, yScale] of [
    ['bush', 'brush', 0.94, 1.22],
    ['grass', 'seed', 0.72, 1.19],
    ['rock', 'shale', 0.59, 0.97],
    ['gravel', 'scree', 0.35, 0.88],
  ]) {
    const m = g.scatter.meshes[key],
      source = lib[id]
    const geo = source.geometry.clone().scale(width, width * yScale, width)

    m.geometry.dispose()
    m.material.dispose()
    m.geometry = geo
    if (source.far)
      m.distantRock = source.far.clone().scale(width, width * yScale, width)
    // Share the calibrated material, including its WebGL shader hooks.
    m.material = source.material
    m.name = 'Survey · ' + key
    m.receiveShadow = true
    m.castShadow = key === 'rock' || key === 'bush'
  }
  seatScatter(g)
}

// Broad arm, pointed primaries and a short fanned tail. The flight rig can
// still animate the two half-spans using their distance from the midline.
export function falcon(mesh) {
  const K = kit(),
    wing = 'cloth',
    mantle = 0x695345,
    breast = 0xb49370,
    charcoal = 0x322c29
  K.loft(
    wing,
    mantle,
    [
      [0, 0, -0.288, 0.016, 0.02],
      [0, 0.006, -0.19, 0.064, 0.06],
      [0, 0.008, -0.057, 0.092, 0.087],
      [0, 0.01, 0.098, 0.1, 0.099],
      [0, 0.019, 0.167, 0.071, 0.067],
      [0, 0.02, 0.214, 0.036, 0.036],
    ],
    'z',
    14,
    0.97,
  )
  K.ellipsoid(wing, breast, [0, -0.038, 0.048], [0.09, 0.069, 0.157])
  K.ellipsoid(wing, charcoal, [0, 0.064, 0.195], [0.078, 0.08, 0.084])
  K.tube(wing, 0xb89446, [0, 0.048, 0.24], [0, 0.035, 0.31], 0.039, 0.009, 9)
  K.tube(wing, 0x1c1812, [0, 0.035, 0.307], [0, 0.013, 0.305], 0.01, 0.002, 6)
  for (const s of [-1, 1]) {
    K.ellipsoid(
      wing,
      0xeab457,
      [s * 0.067, 0.077, 0.221],
      [0.009, 0.017, 0.016],
    )
    K.ellipsoid(
      wing,
      0x070707,
      [s * 0.072, 0.078, 0.224],
      [0.008, 0.013, 0.012],
    )
    K.loft(
      wing,
      mantle,
      [
        [s * 0.046, 0.03, -0.015, 0.048, 0.15],
        [s * 0.23, 0.051, -0.007, 0.038, 0.166],
        [s * 0.429, 0.074, 0.028, 0.028, 0.121],
        [s * 0.696, 0.027, -0.045, 0.014, 0.075],
        [s * 0.89, -0.06, -0.15, 0.004, 0.009],
      ].sort((a, b) => a[0] - b[0]),
      'x',
      10,
    )
    for (let i = 0; i < 15; i++) {
      const t = i / 14,
        x = 0.09 + 0.582 * t,
        y = 0.043 + 0.034 * Math.sin(t * 3.14) - 0.025 * t
      const z = 0.044 - 0.11 * t ** 3
      K.loft(
        wing,
        i > 9 ? charcoal : i % 2 ? 0x755e4c : 0x5c493d,
        [
          [
            s * (x + 0.047 + 0.208 * t ** 3),
            y - 0.07 - 0.041 * t,
            -0.252 - 0.044 * Math.sin(t * 4) - 0.102 * t ** 4,
            0.01,
            0.0045,
          ],
          [
            s * (x + 0.034 + 0.14 * t ** 3),
            y - 0.039,
            -0.196 - 0.014 * t,
            0.038,
            0.009,
          ],
          [s * (x + 0.014), y - 0.004, z - 0.078, 0.048, 0.013],
          [s * x, y, z, 0.018, 0.011],
        ],
        'z',
        7,
      )
    }
  }
  for (let i = -4; i <= 4; i++)
    K.loft(
      wing,
      i % 2 ? mantle : charcoal,
      [
        [i * 0.026, 0, -0.491 + 0.027 * Math.abs(i / 4), 0.014, 0.004],
        [i * 0.021, 0.009, -0.397, 0.026, 0.006],
        [i * 0.006, 0.006, -0.14, 0.024, 0.01],
      ],
      'z',
      7,
    )
  const [bird] = K.finish(new T.Group(), 'Saker falcon')
  for (const attr of ['aAlive', 'aPhase'])
    bird.geometry.setAttribute(attr, mesh.geometry.getAttribute(attr))
  mesh.geometry.dispose()
  mesh.geometry = bird.geometry
  mesh.material.color.set(0xffffff)
  mesh.material.vertexColors = true
  mesh.name = 'Saker falcon'
  mesh.material.needsUpdate = true
  bird.material.dispose()
}

// The supplied animals have individually coloured coat and detail meshes.
// Keep their markings, including the dark facial bands and horns. Vary the
// guard hair and undercoat along the spine, shoulder, neck and lower legs.
export function coat(animal, camel) {
  const scale = camel ? 1.72 : 0.84
  const m = animal.coat || animal.group.children[0]
  const { position: p, normal: n, color: c } = m.geometry.attributes
  if (!c || !n) return
  const out = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / scale,
      y = p.getY(i) / scale,
      z = p.getZ(i) / scale
    const grain =
      0.5 +
      0.5 *
        Math.sin(176 * y + 53 * z + 6 * Math.cos(32 * x + 24 * y)) *
        Math.cos(51 * z - 12 * y)
    const shade = Math.max(0, -n.getY(i))
    const leg = 1 - Math.min(1, y * 1.8)
    const mane = Math.max(0, y - 1.04) * Math.exp(-30 * x * x)
    const flecks = 0.055 * Math.sin(18 * z + 13 * y) * Math.cos(21 * x + 25 * y)
    // The stored tawny coat catches a lot of bounced light in the dunes.
    // Keep the sunlit buff flanks but deepen the mane, joints and throat.
    const throat = Math.max(0, Math.min(1, (z - 0.34) * 4)) * shade
    const density = Math.max(
      0.13,
      (camel ? 0.62 : 0.8) +
        0.135 * grain +
        flecks -
        0.28 * shade -
        0.21 * leg -
        (camel ? 0.61 : 0.29) * mane -
        0.12 * throat,
    )
    out[i * 3] = c.getX(i) * density
    out[i * 3 + 1] = c.getY(i) * density * (camel ? 0.755 : 0.94)
    out[i * 3 + 2] = c.getZ(i) * density * (camel ? 0.605 : 0.9)
  }
  // Warm cinnamon, chestnut, pale and tawny members of the same herd.
  // The simulation index stays stable as the visibility pass compacts it.
  if (camel) {
    const swatch = new T.Color()
    const coats = [0xd1c2b1, 0xf3eada, 0xb4a393, 0xe1d1b9, 0xfff9f0]
    for (let i = 0; i < m.instanceMatrix.count; i++)
      m.setColorAt(i, swatch.setHex(coats[i % coats.length]))
  }
  m.geometry.setAttribute('color', new T.BufferAttribute(out, 3))
  m.material.vertexColors = true
  m.name = camel ? 'Dromedary coat' : 'Gazelle coat'
}
