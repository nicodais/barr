import { distantGhaf } from './ghaf.js'
import { towerProfile } from './tower.js'
import { hasWeathering, surfaceType, packSurface } from './landmark-batch.js'
import { compact } from './compact.js'
import * as T from 'three/webgpu'
import { kit, label } from './parts.js'

const ink = 0x302724,
  wood = 0x774629,
  brass = 0xc8944e,
  silver = 0x928375
function cafe(K) {
  for (const s of [-1, 1]) {
    K.tube(
      'alloy',
      brass,
      [1.21 * s, 1.52, 0.68],
      [1.21 * s, 2.34, 0.68],
      0.018,
    )
    K.tube('cloth', wood, [1.21 * s, 1.73, 0.7], [1.21 * s, 2.08, 0.7], 0.036)
  }
  const sign = label(768, 156, (c, w, h) => {
    c.fillStyle = '#411f19'
    c.fillRect(0, 0, w, h)
    c.strokeStyle = '#db9a55'
    c.lineWidth = 3
    c.strokeRect(10, 10, w - 20, h - 20)
    c.font = '700 55px Barlow, sans-serif'
    c.fillStyle = '#ffdfab'
    c.textAlign = 'center'
    c.fillText('KARAK', 200, 96)
    c.fillText('كرك', 559, 96)
    c.save()
    c.translate(376, 78)
    c.rotate(Math.PI / 4)
    c.fillStyle = '#c48038'
    c.fillRect(-15, -15, 30, 30)
    c.restore()
  })
  const mat = new T.MeshStandardMaterial({ map: sign, roughness: 0.76 })
  mat.addEventListener('dispose', () => sign.dispose())
  K.box('cloth', wood, [0, 1.934, 0.698], [2.43, 0.421, 0.032], 0.013)
  K.add(mat, 0xffffff, new T.PlaneGeometry(2.35, 0.413), [0, 1.934, 0.718])
  for (let i = 0; i < 9; i++) {
    const x = i * 0.373 - 1.49
    K.tube(
      'black',
      ink,
      [x, 2.325 + 0.06 * x, 1.181],
      [x, 2 + 0.06 * x, 1.181],
      0.005,
    )
    K.tube(
      'alloy',
      brass,
      [x, 2 + 0.06 * x, 1.181],
      [x, 1.953 + 0.06 * x, 1.181],
      0.019,
    )
    K.ellipsoid(
      'lens',
      0xffc678,
      [x, 1.939 + 0.06 * x, 1.181],
      [0.031, 0.043, 0.031],
    )
  }
  for (let j = 0; j < 4; j++) {
    const x = 0.522 + j * 0.151
    K.tube(
      'paint',
      j % 2 ? 0x966042 : 0x47514b,
      [x, 1.182, 0.417],
      [x, 1.342, 0.417],
      0.062,
      0.063,
      14,
    )
    K.tube(
      'alloy',
      brass,
      [x, 1.342, 0.417],
      [x, 1.365, 0.417],
      0.064,
      0.063,
      14,
    )
  }
}
function tower(K) {
  K.tube('cloth', 0x7d624c, [0, -3.6, 0], [0, 0.18, 0], 4.59, 4.25, 42)
  for (let j = -3; j <= 3; j++)
    K.box(
      'cloth',
      j % 2 ? wood : 0x67432c,
      [j * 0.194, 6.387, 4.04],
      [0.19, 2.11, 0.077],
      0.01,
    )
  for (const y of [5.46, 6.166, 7.273]) {
    K.box('alloy', ink, [0, y, 4.096], [1.48, 0.092, 0.03])
    for (let j = -3; j <= 3; j++)
      K.tube(
        'alloy',
        brass,
        [j * 0.202, y, 4.105],
        [j * 0.202, y, 4.136],
        0.018,
        0.019,
        8,
      )
  }
  for (const s of [-1, 1]) {
    K.box('cloth', wood, [s * 0.771, 6.37, 4.023], [0.159, 2.31, 0.23], 0.02)
    K.ring('alloy', brass, [s * 0.166, 6.29, 4.17], 0.076, 0.013)
    K.tube(
      'alloy',
      ink,
      [s * 0.166, 6.372, 4.05],
      [s * 0.166, 6.372, 4.19],
      0.024,
    )
  }
  for (let row = 0; row < 2; row++)
    for (let j = 0; j < 6; j++) {
      const a = (j * Math.PI) / 3 + row * 0.5,
        y = row ? 15.4 : 11.5,
        r = 4.3 - (1.4 * y) / 19 + 0.185
      K.box(
        'black',
        0x291e17,
        [r * Math.cos(a), y, r * Math.sin(a)],
        [0.115, 0.948, 0.134],
        0.026,
        [0, -a, 0],
      )
      K.box(
        'cloth',
        0x966c4b,
        [r * Math.cos(a), y - 0.486, r * Math.sin(a)],
        [0.343, 0.096, 0.523],
        0.026,
        [0, -a, 0],
      )
    }
}
function canopy(K) {
  for (let s of [-1, 1]) {
    for (let i = -22; i <= 22; i++) {
      let x = i * 0.217
      K.box(
        'cloth',
        i % 2 ? 0x6c1c18 : 0xc6925a,
        [x, 3.39, 4.57 * s],
        [0.215, 0.22, 0.039],
        0,
      )
      K.tube(
        'cloth',
        0x94613a,
        [x, 3.29, 4.57 * s],
        [x, 3.19 + 0.035 * Math.cos(i), 4.57 * s],
        0.011,
        0.021,
        5,
      )
    }
    for (let x of [-4.36, 0, 4.36]) {
      K.tube('black', ink, [x, 3.55, 4.29 * s], [x, 2.955, 4.29 * s], 0.013)
      K.tube(
        'alloy',
        brass,
        [x, 2.88, 4.29 * s],
        [x, 2.976, 4.29 * s],
        0.14,
        0.058,
        8,
      )
      K.tube(
        'lens',
        0xffbb54,
        [x, 2.644, 4.29 * s],
        [x, 2.88, 4.29 * s],
        0.08,
        0.092,
        8,
      )
      K.tube(
        'alloy',
        brass,
        [x, 2.58, 4.29 * s],
        [x, 2.644, 4.29 * s],
        0.054,
        0.135,
        8,
      )
    }
  }
}
// The landmark builder already grouped the static parts by material in
// world coordinates. Bake exposure, mineral staining and contact shading into
// the existing colour stream without creating extra mesh copies per stone.
export function landmarks(group, location, y) {
  const { x, z, id } = location
  // The vertices of a landmark batch are baked in world coordinates.
  // Bound the whole assembly once, including the optional lit fittings.
  const bounds = new T.Sphere()
  for (const m of group.children) {
    if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere()
    bounds.union(m.geometry.boundingSphere)
  }
  bounds.radius += 6
  group.userData.landmarkBounds = bounds
  for (const m of group.children) {
    if (id === 'oasis' && m.material.color?.getHex() === 0x3d5a5c)
      m.name = 'Oasis pool'
    const { position: p, normal: n, color: c } = m.geometry.attributes
    if (!c || !n || !p) continue
    if (!hasWeathering(m.material)) continue
    const kind = surfaceType(m.material)
    m.material.vertexColors = true
    for (let j = 0; j < p.count; j++) {
      const h = p.getY(j) - y,
        u = p.getX(j) - x,
        v = p.getZ(j) - z
      const sky = n.getY(j) * 0.5 + 0.5
      const grain =
        Math.sin(17.61 * u + 22.11 * v + 0.7 * h) * Math.cos(h * 8.5 + u * 0.7)
      let light =
        (0.58 + 0.52 * sky) * (0.74 + 0.26 * Math.min(1, Math.max(0, h * 2)))
      if (kind === 'stone')
        light *=
          0.94 + 0.095 * grain + 0.084 * Math.sin(h * 2.8 + u * 0.74 + v * 0.18)
      if (kind === 'wood')
        light *= 0.92 + 0.07 * grain + 0.087 * Math.cos(12 * u + 17 * v)
      if (kind === 'cloth') {
        const stripe = Math.cos((v * 0.5 + u) * 17.71)
        light *= 0.79 + 0.16 * Math.sin(7.38 * h + u * 3.7) + 0.065 * grain
        if (stripe > 0.88 && Math.abs(n.getY(j)) > 0.57) light *= 1.26
      }
      c.setXYZ(
        j,
        c.getX(j) * light,
        c.getY(j) * light * 0.976,
        c.getZ(j) * light * 0.93,
      )
    }
  }
  const tree = id === 'ghaf' ? distantGhaf(group, location) : null
  for (const m of group.children) compact(m.geometry)
  if (tree) group.add(...tree)
  for (const m of group.children) packSurface(m.geometry)
  if (!['teastand', 'watchtower', 'majlis'].includes(id)) return
  const K = kit()
  if (id === 'teastand') cafe(K)
  if (id === 'watchtower') tower(K)
  if (id === 'majlis') canopy(K)
  const root = new T.Group()
  root.position.set(x, y, z)
  K.finish(root, id)
  group.add(root)
  if (id === 'watchtower') towerProfile(group, x, y, z)
}
