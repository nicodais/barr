// Static subassemblies use a handful of indexed meshes with per-vertex
// colours. Chassis, suspension and spinning parts remain separate.
import * as T from 'three/webgpu'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
const up = new T.Vector3(0, 1, 0)
export const v = (a) => new T.Vector3(...a)
export function kit() {
  const batches = new Map()
  const add = (
    surface,
    color,
    geometry,
    pos = [0, 0, 0],
    rotation = [0, 0, 0],
  ) => {
    let g = geometry
    if (!g.index) {
      const list = Array.from(
        { length: g.attributes.position.count },
        (_, i) => i,
      )
      g.setIndex(list)
    }
    if (!g.attributes.normal) g.computeVertexNormals()
    const n = g.attributes.position.count
    if (!g.attributes.uv)
      g.setAttribute('uv', new T.BufferAttribute(new Float32Array(n * 2), 2))
    if (!g.attributes.color) {
      const col = new T.Color(color)
      const a = new Float32Array(3 * n)
      for (let i = 0; i < n; i++) col.toArray(a, 3 * i)
      g.setAttribute('color', new T.BufferAttribute(a, 3))
    }
    if (rotation.isQuaternion) g.applyQuaternion(rotation)
    else if (rotation.some((x) => x !== 0))
      g.applyQuaternion(
        new T.Quaternion().setFromEuler(new T.Euler(...rotation)),
      )
    g.translate(...pos)
    if (!batches.has(surface)) batches.set(surface, [])
    batches.get(surface).push(g)
    return g
  }
  const box = (s, c, p, d, r = 0, o = [0, 0, 0]) =>
    add(
      s,
      c,
      r ? new RoundedBoxGeometry(...d, 1, r) : new T.BoxGeometry(...d),
      p,
      o,
    )
  const tube = (s, c, a, b, r, r2 = r, count = 10, open = false) => {
    const start = v(a),
      end = v(b),
      vec = end.clone().sub(start)
    return add(
      s,
      c,
      new T.CylinderGeometry(r2, r, vec.length(), count, 1, open),
      start.lerp(end, 0.5).toArray(),
      new T.Quaternion().setFromUnitVectors(up, vec.normalize()),
    )
  }
  const ellipsoid = (s, c, p, xyz, angle = 0) =>
    add(s, c, new T.SphereGeometry(1, 16, 10).scale(...xyz), p, [angle, 0, 0])
  const ring = (s, c, p, r, d, rot = [0, 0, 0], n = 28) =>
    add(s, c, new T.TorusGeometry(r, d, 7, n), p, rot)
  const path = (s, c, a, d) =>
    add(
      s,
      c,
      new T.TubeGeometry(
        new T.CatmullRomCurve3(a.map(v)),
        a.length * 3,
        d,
        8,
        false,
      ),
    )
  // Loft through elliptic cross sections. Widths and radii vary at each station.
  function loft(s, c, rows, axis = 'y', count = 16, power = 0.75) {
    const P = [],
      I = []
    function f(u) {
      return Math.sign(u) * Math.pow(Math.abs(u), power)
    }
    for (let j = 0; j < rows.length; j++) {
      let [x, y, z, w, d] = rows[j]
      for (let i = 0; i < count; i++) {
        let t = (i * Math.PI * 2) / count,
          u = f(Math.cos(t)) * w,
          b = f(Math.sin(t)) * d
        if (axis === 'y') P.push(x + u, y, z + b)
        if (axis === 'z') P.push(x + u, y - b, z)
        if (axis === 'x') P.push(x, y - u, z + b)
        let k = j * count + i,
          l = j * count + ((i + 1) % count)
        if (j) I.push(k - count, k, l, l, l - count, k - count)
      }
    }
    for (let i = 2, k = (rows.length - 1) * count; i < count; i++)
      I.push(0, i - 1, i, k, k + i, k + i - 1)
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3))
    g.setIndex(I)
    return add(s, c, g)
  }
  function finish(root, name) {
    const out = []
    for (let [surface, parts] of batches) {
      const geo = mergeGeometries(parts, false)
      for (let p of parts) p.dispose()
      geo.computeBoundingSphere()
      const mat =
        typeof surface === 'string'
          ? new T.MeshStandardMaterial({
              vertexColors: true,
              ...{
                black: { roughness: 0.76, metalness: 0.08 },
                alloy: { roughness: 0.33, metalness: 0.71 },
                paint: { roughness: 0.26, metalness: 0.26 },
                cloth: { roughness: 0.96, metalness: 0 },
                lens: {
                  roughness: 0.19,
                  metalness: 0.38,
                  emissive: 0xffecd6,
                  emissiveIntensity: 0.9,
                },
                red: {
                  roughness: 0.25,
                  emissive: 0xff1203,
                  emissiveIntensity: 0.77,
                },
              }[surface],
            })
          : surface
      const m = new T.Mesh(geo, mat)
      m.name =
        name + ' · ' + (typeof surface === 'string' ? surface : 'graphics')
      m.castShadow = !mat.transparent
      m.receiveShadow = true
      m.userData.bespoke = true
      root.add(m)
      out.push(m)
    }
    batches.clear()
    return out
  }
  return { add, box, tube, ellipsoid, ring, path, loft, finish }
}
export function label(w, h, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const c = canvas.getContext('2d')
  draw(c, w, h)
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}
