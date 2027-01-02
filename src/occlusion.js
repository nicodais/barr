import { BufferAttribute } from 'three/webgpu'
// Rasterise the six sides of a model in local space at assembly time.
// Visibility is stable across camera movement, including devices without
// dynamic shadows. Dynamic wheel and link transforms are never baked.
const cache = new Map()
const clamp = (x) => Math.max(0, Math.min(1, x))
export const profiles = new WeakMap()
function raster(parts, axis, sign, step, dots) {
  const N = 128,
    depth = new Float32Array(N * N).fill(-1000)
  const u = (axis + 1) % 3,
    v = (u + 1) % 3
  for (const { geometry: g } of parts) {
    const p = g.attributes.position.array,
      idx = g.index?.array
    const count = idx ? idx.length : p.length / 3
    for (let i = 0; i < count; i += 3) {
      const j = 3 * (idx ? idx[i] : i),
        k = 3 * (idx ? idx[i + 1] : i + 1),
        l = 3 * (idx ? idx[i + 2] : i + 2)
      const a = 64 + p[j + u] * step,
        b = 64 + p[j + v] * step
      const c = 64 + p[k + u] * step,
        d = 64 + p[k + v] * step
      const e = 64 + p[l + u] * step,
        f = 64 + p[l + v] * step
      const den = (c - a) * (f - b) - (d - b) * (e - a)
      if (Math.abs(den) < 0.06) continue
      const x0 = Math.max(0, Math.ceil(Math.min(a, c, e))),
        x1 = Math.min(127, Math.max(a, c, e))
      const y0 = Math.max(0, Math.ceil(Math.min(b, d, f))),
        y1 = Math.min(127, Math.max(b, d, f))
      const h = p[j + axis],
        dh = p[k + axis] - h,
        dh2 = p[l + axis] - h
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const s = ((x - a) * (f - b) - (y - b) * (e - a)) / den,
            t = ((y - b) * (c - a) - (x - a) * (d - b)) / den
          if (s < 0 || t < 0 || s + t > 1) continue
          const q = y * N + x
          depth[q] = Math.max(depth[q], sign * (h + s * dh + t * dh2))
        }
    }
  }
  // Keep a sparse sample of the six depth faces. Projecting this shell
  // needs no separate draw of the full car on phones without a shadow map.
  const stride = step > 30 ? 3 : 2
  const p = [0, 0, 0]
  for (let y = 1; y < N; y += stride)
    for (let x = 1; x < N; x += stride) {
      const z = depth[y * N + x]
      if (z < -900) continue
      p[u] = (x + 0.5 - 64) / step
      p[v] = (y + 0.5 - 64) / step
      p[axis] = z * sign
      dots.push(p[0], p[1], p[2])
    }
  for (const { geometry: g, ao } of parts) {
    const p = g.attributes.position.array,
      n = g.attributes.normal.array
    for (let j = 0, i = 0; j < p.length; j += 3, i++) {
      const face = sign * n[j + axis]
      if (face < -0.14) continue
      const x = Math.round(64 + p[j + u] * step + n[j + u] * 1.1)
      const y = Math.round(64 + p[j + v] * step + n[j + v] * 1.1)
      if (x < 1 || y < 1 || x > 126 || y > 126) continue
      const q = y * N + x,
        h = p[j + axis] * sign
      let shade = 0
      for (let k = -1; k <= 1; k++)
        for (let l = -1; l <= 1; l++) {
          const delta = (depth[q + l + k * N] - h) * step
          if (delta > 1.08) shade += clamp((delta - 1.08) * 1.45)
        }
      ao[i] +=
        shade *
        (0.008 + Math.max(0, face) * 0.014) *
        (axis === 1 && sign === 1 ? 1.64 : 1)
    }
  }
}
export function bake(frame, body) {
  const parts = []
  for (const mesh of frame.children) {
    if (
      !mesh.isMesh ||
      mesh.material.transparent ||
      mesh.material.alphaTest ||
      mesh.material.emissiveIntensity === 0.36 ||
      mesh.material.map ||
      mesh.position.lengthSq() > 0
    )
      continue
    if (
      mesh.geometry.type === 'CylinderGeometry' ||
      mesh.geometry.type === 'TubeGeometry'
    )
      continue
    const g = mesh.geometry
    if (g.attributes.normal && g.attributes.position.count > 80)
      parts.push({ geometry: g, mesh })
  }
  const signature =
    body + parts.map((p) => p.geometry.attributes.position.count).join(',')
  let saved = cache.get(signature)
  if (!saved) {
    for (const p of parts)
      p.ao = new Float32Array(p.geometry.attributes.position.count)
    const dots = []
    for (const a of [0, 1, 2])
      for (const s of [-1, 1])
        raster(
          parts,
          a,
          s,
          body === 'moto' ? 48 : body === 'buggy' ? 36 : 22,
          dots,
        )
    saved = parts.map(({ geometry: g, ao }) => {
      const { normal, position } = g.attributes
      const values = new Uint8Array(ao.length)
      for (let i = 0; i < ao.length; i++) {
        const low = clamp((0.08 - position.getY(i)) * 1.72)
        const occlusion = Math.min(
          0.64,
          ao[i] * 1.19 + 0.18 * low + 0.17 * Math.max(0, -normal.getY(i)),
        )
        values[i] = Math.round((1 - occlusion) * 255)
      }
      return values
    })
    saved.shell = new Float32Array(dots)
    cache.set(signature, saved)
  }
  profiles.set(frame, saved.shell)
  for (const [index, { mesh, geometry: g }] of parts.entries()) {
    const v = saved[index],
      colour = mesh.material.vertexColors ? g.attributes.color : null
    // Write the final buffer directly. Keep the original eight-bit
    // quantization for both plain metal and painted panels.
    const a = new Float32Array(v.length * 3)
    for (let i = 0; i < v.length; i++) {
      const j = i * 3
      if (!colour) {
        a[j] = a[j + 1] = a[j + 2] = v[i] / 255
        continue
      }
      for (let k = 0; k < 3; k++)
        a[j + k] =
          Math.min(255, Math.round(v[i] * colour.getComponent(i, k))) / 255
    }
    g.setAttribute('color', new BufferAttribute(a, 3))
    mesh.material.vertexColors = true
  }
}
