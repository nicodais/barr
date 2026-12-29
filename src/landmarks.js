import { distantGhaf } from './ghaf.js'
import { hasWeathering, surfaceType, packSurface } from './landmark-batch.js'
import { compact } from './compact.js'
import * as T from 'three/webgpu'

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
  // Desktop ghaf. Other sites supply their own ground contacts.
  const shapes = []
  if (id === 'ghaf') {
    shapes.push(
      [x, z, 0.81, 4.5, 0, 0.9, 1.19],
      [x, z, 4.6, 8.1, 3.5, 0.64, 3.9],
    )
  }
  group.userData.sunShapes = shapes
}
