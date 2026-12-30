import { BufferAttribute, BufferGeometry, Color } from 'three/webgpu'

// Two growth stages of a desert bunchgrass. The existing cell transforms
// supply scale and azimuth, and the tyre rig folds the whole clump. Each
// ribbon is solid from the buried crown to its tip, without relying on cutout texture mips.
export function duneGrass(seed) {
  const vertices = [],
    colors = [],
    normals = [],
    faces = []
  const root = new Color(0x654026)
  const blade = new Color()
  const straw = new Color(0xbfa475)
  const husk = new Color(0x846638)
  const tip = new Color(0xe6cf91)
  const count = seed ? 6 : 11
  for (let i = 0; i < count; i++) {
    const a = 2.39996 * i + (seed ? 1.9 : 0)
    const ca = Math.cos(a),
      sa = Math.sin(a)
    const turn = a + Math.sin(i * 3.69 + 0.23) * 0.95
    const dx = -Math.sin(turn),
      dz = Math.cos(turn)
    const height = (seed ? 0.48 : 0.55) * (0.82 + 0.18 * Math.cos(i * 1.43))
    const spread = (seed ? 0.39 : 0.46) * (0.71 - 0.27 * Math.cos(i * 1.83))
    const width = (seed ? 0.023 : 0.021) * (1 + Math.sin(i * 0.98) * 0.31)
    const start = vertices.length / 3
    // The rounded normal field belongs to the tuft. Using the flat strip
    // normal on the individual tips gives them distracting dark flashes.
    function point(radius, h, w, tint, rise = 0.6, fold = 0) {
      vertices.push(
        ca * radius + w * dx + h * h * 0.106 + fold * dz,
        h,
        sa * radius + w * dz - fold * dx,
      )
      const r = 1 / Math.sqrt(1 + rise * rise)
      normals.push(ca * r, rise * r, sa * r)
      colors.push(tint.r, tint.g, tint.b)
    }
    blade.setHex([0x907349, 0x807a51, 0x685e34, 0x997643][i % 4])
    if (i < 8) {
      point(spread * 0.12, 0, 0, root)
      point(spread * 0.43, height * 0.67, -width, blade)
      point(spread * 0.43, height * 0.67, width, blade)
      point(spread, height * (1 - spread * 0.91), width * 1.4, straw, 1.6)
      faces.push(start, start + 1, start + 2, start + 1, start + 3, start + 2)
    } else {
      point(0.028, 0, -width, root)
      point(0.028, 0, width, root)
      point(spread * 0.31, height, 0, straw, 1.4)
      faces.push(start, start + 2, start + 1)
    }
    if (seed && i < 3) {
      // A folded stalk has a continuous silhouette even edge-on. The
      // ripening heads lean progressively further into the wind.
      const base = vertices.length / 3
      const h = 1 - i * 0.09
      const reach = 0.1 + i * 0.035
      point(0.015, 0, -0.012, root)
      point(0.015, 0, 0, root, 0.6, 0.018)
      point(0.015, 0, 0.012, root)
      point(reach, h - 0.18, -0.014, husk)
      point(reach, h - 0.18, 0, straw, 0.6, 0.022)
      point(reach, h - 0.18, 0.014, husk)
      point(reach + 0.063, h, 0, tip, 1.1)
      for (let j = base; j < base + 2; j++) {
        faces.push(j, j + 3, j + 1, j + 1, j + 3, j + 4)
        faces.push(j + 3, base + 6, j + 4)
      }
    }
  }
  const geo = new BufferGeometry()
  geo.setAttribute(
    'position',
    new BufferAttribute(new Float32Array(vertices), 3),
  )
  geo.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3))
  geo.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3))
  geo.setIndex(faces)
  geo.computeBoundingBox()
  geo.computeBoundingSphere()
  return geo
}
