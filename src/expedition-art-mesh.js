// Build scenery in world space once. Each local cluster is a single indexed
// draw per surface, including the small hardware and people. No per-prop
// matrices, light lists or GPU allocations in the frame loop.
import * as T from 'three/webgpu'
export const tau = 2 * Math.PI
export const clamp = (v, l = 0, h = 1) => Math.min(h, Math.max(l, v))
export const hash = (seed) => {
  let h = Math.imul(seed | 0, 0x9e3779b9)
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

// Use the same 2 m triangular surface as the near mesh and tyre queries.
// Baking from the continuous height function at each prop instead would
// leave feet and wheels floating on sharp windward ridges.
export function floorOf(g) {
  const cache = new Map()
  function sample(x, z) {
    const key = x * 32768 + z
    if (cache.has(key)) return cache.get(key)
    const y = g.groundAt(x, z)
    cache.set(key, y)
    return y
  }
  function floor(x, z) {
    const i = Math.floor(x * 0.5) * 2,
      j = Math.floor(z * 0.5) * 2
    const a = (x - i) * 0.5,
      b = (z - j) * 0.5
    const lo = sample(i, j),
      hi = sample(i + 2, j + 2)
    if (a > b) return (1 - a) * lo + (a - b) * sample(i + 2, j) + b * hi
    return (1 - b) * lo + (b - a) * sample(i, j + 2) + a * hi
  }
  floor.clear = () => cache.clear()
  return floor
}

export function local(p, height, turn = 0) {
  const yaw = p.yaw + turn,
    c = Math.cos(yaw),
    s = Math.sin(yaw)
  const base = height(p.x, p.z)
  const transform = (x, y, z) => [
    p.x + x * c + z * s,
    base + y,
    p.z + z * c - x * s,
  ]
  transform.ground = (x, z) => {
    const u = p.x + x * c + z * s,
      v = p.z + z * c - x * s
    return height(u, v) - base
  }
  return transform
}

const swatch = new Map()
function tint(hex) {
  if (!swatch.has(hex)) swatch.set(hex, new T.Color(hex))
  return swatch.get(hex)
}
const up = new T.Vector3(0, 1, 0)
const ax = new T.Vector3(),
  bx = new T.Vector3(),
  cz = new T.Vector3()
export class Batch {
  xyz = []
  rgb = []
  uv = []
  ids = []
  constructor(alpha = false) {
    this.alpha = alpha
  }
  v(p, color, light = 1, u = 0.93, v = 0.94, alpha = 1) {
    const index = this.xyz.length / 3
    this.xyz.push(p[0], p[1], p[2])
    const col = typeof color === 'number' ? tint(color) : color
    this.rgb.push(col.r * light, col.g * light, col.b * light)
    if (this.alpha) this.rgb.push(alpha)
    this.uv.push(u, v)
    return index
  }
  join(a, b, c, d) {
    this.ids.push(a, b, c, a, c, d)
  }
  face(a, b, c, d, ink, light = 1, rect) {
    const [l, r, y, t] = rect || [0.93, 0.93, 0.94, 0.94]
    this.join(
      this.v(a, ink, light, l, y),
      this.v(b, ink, light, r, y),
      this.v(c, ink, light, r, t),
      this.v(d, ink, light, l, t),
    )
  }
  box(f, x, y, z, width, height, depth, ink) {
    const w = width * 0.5,
      h = height * 0.5,
      d = depth * 0.5
    const a = f(x - w, y - h, z - d),
      b = f(x + w, y - h, z - d),
      c = f(x + w, y - h, z + d),
      e = f(x - w, y - h, z + d)
    const A = f(x - w, y + h, z - d),
      B = f(x + w, y + h, z - d),
      C = f(x + w, y + h, z + d),
      E = f(x - w, y + h, z + d)
    this.face(a, A, B, b, ink)
    this.face(c, C, E, e, ink)
    this.face(b, B, C, c, ink)
    this.face(e, E, A, a, ink)
    this.face(A, E, C, B, ink)
    this.face(a, b, c, e, ink, 0.7)
  }
  rod(a, b, r, ink, n = 5, r2 = r, closed = false) {
    ax.fromArray(a)
    bx.fromArray(b)
    cz.subVectors(bx, ax)
    if (cz.lengthSq() < 1e-8) return
    cz.normalize()
    if (Math.abs(cz.y) < 0.97) ax.crossVectors(up, cz).normalize()
    else ax.set(cz.y, -cz.x, 0).normalize()
    bx.crossVectors(cz, ax)
    const bottom = this.xyz.length / 3
    for (let i = 0; i < n; i++) {
      const ca = Math.cos((tau * i) / n),
        sa = Math.sin((tau * i) / n)
      const u = ax.x * ca + bx.x * sa,
        v = ax.y * ca + bx.y * sa,
        w = ax.z * ca + bx.z * sa
      this.v([a[0] + r * u, a[1] + r * v, a[2] + r * w], ink, 0.83)
      this.v([b[0] + r2 * u, b[1] + r2 * v, b[2] + r2 * w], ink)
      const j = bottom + 2 * i,
        k = bottom + 2 * ((i + 1) % n)
      this.join(j, k, k + 1, j + 1)
      if (closed && i > 0 && i < n - 1)
        this.ids.push(bottom, k, j, bottom + 1, j + 1, k + 1)
    }
  }
  geometry() {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(this.xyz, 3))
    geo.setAttribute(
      'color',
      new T.Float32BufferAttribute(this.rgb, this.alpha ? 4 : 3),
    )
    geo.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    geo.setIndex(this.ids)
    if (this.alpha) {
      const n = new Float32Array(this.xyz.length)
      for (let i = 1; i < n.length; i += 3) n[i] = 1
      geo.setAttribute('normal', new T.BufferAttribute(n, 3))
    } else geo.computeVertexNormals()
    geo.computeBoundingSphere()
    // A finished batch is immutable. Retain only the packed buffers rather
    // than keeping the larger construction arrays for an entire event.
    this.xyz = this.rgb = this.uv = this.ids = null
    return geo
  }
  mesh(material, name) {
    if (!this.ids.length) return null
    const mesh = new T.Mesh(this.geometry(), material)
    mesh.name = name
    mesh.receiveShadow = !material.transparent
    return mesh
  }
}

// The lower left tile is a woven blanket, upper left a slashed pennant,
// lower right the chequered marker. White selvage supplies neutral alloy,
// canvas and timber without extra material slots.
export function textile() {
  const size = 256,
    data = new Uint8Array(size * size * 4)
  const swatches = [
    0x31201b, 0xb0431f, 0xffdb90, 0x6c1818, 0xead6a0, 0x1c1919, 0xeb5a18,
    0xfff2d9, 0x23222a, 0xffffff, 0xbbefe9,
  ].map((c) => [(c >> 16) & 255, (c >> 8) & 255, c & 255])
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 256; x++) {
      let k = 9
      if (x < 128 && y < 128) {
        const band = y % 32
        k =
          band < 3
            ? 0
            : band < 5
              ? 4
              : band < 11
                ? 3
                : band < 12
                  ? 1
                  : band < 19
                    ? 0
                    : band < 22
                      ? 4
                      : band < 27
                        ? 3
                        : 1
        if (band > 5 && band < 27) {
          const d = Math.abs(7.5 - (x % 16)) + Math.abs(15.5 - band)
          if (d < 3 || d === 7 || d === 9) k = d === 7 ? 2 : 4
        }
      } else if (x < 128) {
        const wing = Math.abs(63.5 - x)
        const ribbon = (y - 128 + 0.51 * wing) % 43
        k = wing > 59 ? 5 : ribbon < 5 ? 5 : ribbon < 12 ? 7 : 6
      } else if (y < 128) k = ((x >> 4) + (y >> 4)) & 1 ? 8 : 7
      const p = (y * size + x) * 4,
        sw = swatches[k]
      const f = k === 9 ? 1 : 0.94 + 0.045 * hash(p) + 0.04 * ((x ^ y) & 1)
      for (let c = 0; c < 3; c++)
        data[p + c] = Math.min(255, Math.round(f * sw[c]))
      data[p + 3] = 255
    }
  const map = new T.DataTexture(data, size, size)
  map.colorSpace = T.SRGBColorSpace
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  // Timber, iron and other solid faces share a single white texel. Their
  // constant UVs give anisotropic sampling a zero-length axis, producing
  // black fragments on WebKit GL. Trilinear mipmaps suit both kinds of UV.
  map.anisotropy = 1
  map.needsUpdate = true
  return map
}

// A flexible footprint or light pool is sampled onto the local sand.
// Use a soft zero-alpha edge and a small depth offset even on steep faces.
export function pool(
  batch,
  f,
  x,
  z,
  rx,
  rz,
  color,
  opacity,
  segments = 8,
  falloff = 1.6,
  light = 1,
) {
  const cols = segments + 1
  for (let v = 0; v <= segments; v++)
    for (let u = 0; u <= segments; u++) {
      const a = (u * 2) / segments - 1,
        b = (v * 2) / segments - 1
      const dx = x + a * rx,
        dz = z + b * rz
      const alpha = opacity * Math.max(0, 1 - (a * a + b * b)) ** falloff
      const n = batch.v(
        f(dx, f.ground(dx, dz) + 0.051, dz),
        color,
        light,
        0.93,
        0.94,
        alpha,
      )
      if (u && v) batch.join(n - cols - 1, n - 1, n, n - cols)
    }
}

export function groundMaterial(radiant = false) {
  const mat = new T.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    blending: radiant ? T.AdditiveBlending : T.NormalBlending,
    fog: !radiant,
  })
  mat.forceSinglePass = true
  return mat
}
