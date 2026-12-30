import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Vector3,
} from 'three/webgpu'

// Silvery saltbush on upright stems, and a lower, sun-bleached thorn.
// Build each once. Keep the existing metre-scale pivots, wind orientation
// and tyre flex, with solid silhouettes even below the last texture mip.
export function desertShrub(thorn) {
  const positions = [],
    normals = [],
    colors = [],
    faces = []
  const wood = new Color(0x65422a),
    bark = new Color(0x87613d)
  const foliage = (
    thorn
      ? [0x947a48, 0x717039, 0x8f7048, 0x726635]
      : [0x687146, 0x71774a, 0x838356, 0x576446]
  ).map((c) => new Color(c))
  const sun = new Color(thorn ? 0xd3ac69 : 0xa7ae75)
  const base = new Color(0x4a3724)
  const count = thorn ? 11 : 9
  const turn = 2.399963
  const at = (i) => new Vector3().fromArray(positions, i * 3)
  const axis = (a, r, h) => new Vector3(Math.cos(a) * r, h, Math.sin(a) * r)
  // Bend and shade the crown as a volume. Short lateral leaves catch
  // light on their rims and stay shaded near the woody junction.
  function point(p, c, a, y) {
    const n = axis(a, 1, y).normalize()
    normals.push(n.x, n.y, n.z)
    colors.push(c.r, c.g, c.b)
    positions.push(p.x, p.y, p.z)
    return positions.length / 3 - 1
  }
  function leaves(node, a, tint, size, blades = 3) {
    const joint = at(node)
    for (let i = 0; i < blades; i++) {
      const dir = a + turn * i
      const reach = size * (0.75 + 0.24 * Math.cos(1.7 * dir))
      const rise = size * (0.35 + 0.46 * Math.sin(dir * 3.22))
      const mid = joint
        .clone()
        .add(axis(dir, reach * 0.43, rise * 0.49 + size * 0.115))
      const w = axis(
        dir + Math.PI * 0.5,
        size * (thorn ? 0.116 : 0.122),
        size * 0.055 * Math.cos(dir),
      )
      const left = point(mid.clone().add(w), tint, dir - 0.52, 0.8)
      const right = point(mid.sub(w), tint, dir + 0.52, 0.94)
      const tip = point(
        joint.clone().add(axis(dir, reach, rise)),
        sun,
        dir,
        1.6,
      )
      faces.push(node, left, right, left, tip, right)
    }
  }
  for (let i = 0; i < count; i++) {
    const a = i * turn + (thorn ? 0.37 : 0)
    const tint = foliage[i % 4]
    const spread = Math.sqrt((i + 0.38) / count)
    const r = (thorn ? 0.41 : 0.33) * spread
    const h =
      (thorn ? 0.54 : 0.81) *
      (1 - 0.51 * spread ** 2) *
      (0.9 + 0.12 * Math.cos(i * 4.17))
    const bend = a + 0.55 * Math.sin(3.7 * i + 0.6)
    const elbow = axis(bend, r * 0.53, h * (0.48 + 0.07 * Math.cos(a)))
    const start = positions.length / 3
    // Tapered triangular sticks run through the sand line. Attach both
    // forks to the actual knuckle, including the narrow side branches.
    for (let j = 0; j < 3; j++) {
      const f = a + (j * 2 * Math.PI) / 3
      point(axis(a, 0.027, 0).add(axis(f, 0.016, 0)), base, f, 0.26)
      point(
        elbow.clone().add(axis(f, 0.011, 0)),
        j === 1 ? wood : bark,
        f,
        0.57,
      )
    }
    const end = axis(a, r, h)
    end.x += 0.087 * h * h
    const crown = point(end, tint, a, 0.91)
    for (let j = 0; j < 3; j++) {
      const v = start + j * 2,
        w = start + ((j + 1) % 3) * 2
      faces.push(v, v + 1, w, w, v + 1, w + 1, v + 1, crown, w + 1)
    }
    const size = (thorn ? 0.114 : 0.143) * (1 + 0.2 * Math.sin(1.14 * a))
    leaves(crown, bend, tint, size, thorn ? 3 : 4)
    if (!thorn) leaves(start + 1, a, tint, size * 0.76, 2)
    for (const side of [-1, 1]) {
      const node = start + (side === 1 ? 3 : 5)
      const dir = bend + side * (0.92 + 0.38 * Math.cos(a))
      const shoot = axis(dir, 0.11 + r * 0.14, h * (side === 1 ? 0.4 : 0.21))
      const mid = at(node).addScaledVector(shoot, 0.47)
      mid.y += 0.023 * side
      const cross = axis(dir + 1.57, 0.009, 0.005)
      const u = point(mid.clone().add(cross), bark, dir, 0.44)
      const v = point(mid.sub(cross), wood, dir, 0.68)
      const tip = point(at(node).add(shoot), bark, dir, 1)
      faces.push(node, u, v, u, tip, v)
      leaves(tip, dir, tint, size * (side === 1 ? 0.91 : 0.77))
      if (thorn || side === 1) {
        const spike = at(u).add(
          axis(dir + side * 0.71, 0.061, thorn ? 0.053 : 0.086),
        )
        faces.push(u, point(spike, sun, dir, 1.26), v)
      }
    }
  }
  const geometry = new BufferGeometry()
  for (const [key, data] of [
    ['position', positions],
    ['normal', normals],
    ['color', colors],
  ])
    geometry.setAttribute(key, new Float32BufferAttribute(data, 3))
  geometry.setIndex(faces)
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}
