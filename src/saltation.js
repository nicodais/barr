import {
  Mesh,
  BufferAttribute,
  BufferGeometry,
  MeshBasicMaterial,
  DynamicDrawUsage,
} from 'three/webgpu'
import { groundAt } from './spindrift.js'
import { uploadPrefix } from './scatter-lod.js'
const sat = (x) => Math.min(1, Math.max(0, x))

// Dense skips at the breaking edge of the bow. These are small packets of
// grains, moving too low and too fast to follow the fine dust in the air.
// They share the fan's displaced mass. The fixed-step transport deposits into the bed.
export function saltation(g, mobile) {
  const bed = g.terrain.surface
  const N = mobile ? 144 : 288
  const pool = Array.from({ length: N }, () => ({
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    age: 0,
    first: 0,
    life: 0,
    r: 0,
    hit: false,
    fx: 0,
    fz: 0,
    c: 0,
    nx: 0,
    nz: 0,
    ny: 1,
  }))
  const index = new Uint16Array(N * 18)
  const tris = [0, 1, 2, 0, 2, 3, 0, 3, 1, 4, 2, 1, 4, 3, 2, 4, 1, 3]
  for (let k = 0, i = 0; k < N; k++)
    for (const a of tris) index[i++] = k * 5 + a
  const geo = new BufferGeometry()
  const pos = new BufferAttribute(new Float32Array(N * 15), 3).setUsage(
    DynamicDrawUsage,
  )
  const rgba = new BufferAttribute(new Float32Array(N * 20), 4).setUsage(
    DynamicDrawUsage,
  )
  geo.setAttribute('position', pos)
  geo.setAttribute('color', rgba)
  geo.setIndex(new BufferAttribute(index, 1))
  geo.setDrawRange(0, 0)
  const mesh = new Mesh(
    geo,
    new MeshBasicMaterial({
      vertexColors: true,
      fog: false,
      transparent: true,
      depthWrite: false,
    }),
  )
  mesh.frustumCulled = false
  mesh.renderOrder = 9
  mesh.name = 'Skipping sand'
  g.rig.scene.add(mesh)
  const carry = new Float32Array(4)
  let active = 0,
    seed = 3401,
    now = 0
  const random = () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  function clear() {
    seed = 3401
    active = 0
    now = bed.time
    carry.fill(0)
    mesh.visible = false
    geo.setDrawRange(0, 0)
  }
  clear()
  function launch(i, r, w, bike, delta, span, landing) {
    if (!w || w.press < 0.1) return
    const plough = sat(w.bank * Math.min(1, Math.abs(w.side) * 0.64))
    const strength = sat(
      0.72 * plough + 0.64 * Math.max(0, w.flow - 0.44) + landing * 0.95,
    )
    if (strength < 0.07) return
    const load = strength * sat(w.press) * sat(w.cut * 17)
    // Sample along distance as well as elapsed time to avoid clumps at
    // 20–30 Hz. Do not bridge wheels on take-off or a vehicle reset.
    const budget = mobile ? 1 : 1.82
    const count =
      carry[i] +
      load * budget * (Math.min(1.6, delta) * 4.9 + Math.min(span, 0.052) * 52)
    carry[i] = count - Math.floor(count)
    for (let j = Math.floor(count); j > 0 && active < N; j--) {
      const p = pool[active++]
      const t = r.head ? 0 : Math.min(span, 0.052) * random()
      const s = Math.sign(w.shear) * Math.sign(w.forward) || (i % 2 ? 1 : -1)
      const out = (bike ? 0.082 : 0.188) + 0.073 * random() + 0.032 * plough
      const v = s * out - w.side * Math.sign(w.forward) * t
      const u = (random() - 0.8) * 0.44 - Math.abs(w.forward) * t
      const dx = r.fz * v + r.fx * u,
        dz = -r.fx * v + r.fz * u
      p.x = r.x + dx
      p.z = r.z + dz
      p.y = r.y + 0.036 + plough * w.cut * 1.37 - (dx * r.nx + dz * r.nz) / r.ny
      p.nx = r.nx
      p.ny = r.ny
      p.nz = r.nz
      const sideways =
        s *
        (0.48 + Math.min(6, Math.abs(w.side) * 0.76) * (0.3 + 0.77 * random()))
      const eject =
        (random() - 0.91) * (1.7 + 4.83 * w.flow) + Math.abs(w.forward) * 0.081
      p.vx = r.fz * sideways + r.fx * eject
      p.vz = -r.fx * sideways + r.fz * eject
      p.vy =
        0.37 +
        (1.12 + 1.6 * strength) * random() -
        (p.vx * r.nx + p.vz * r.nz) / r.ny
      const angle = 6.283 * random()
      p.fx = Math.sin(angle)
      p.fz = Math.cos(angle)
      p.r = (0.006 + 0.016 * random() ** 2) * (0.73 + 0.55 * strength)
      p.c = 0.36 + 0.61 * random()
      p.life = 0.31 + 0.36 * random()
      p.age = 0
      p.first = t
      p.hit = false
    }
  }
  function update(light) {
    const dt = Math.min(0.08, Math.max(0, bed.time - now))
    now = bed.time
    const pigment = g.airborneColor,
      sun = g.sunDir
    const grav = g.vehicle?.tuning?.gravity || 9.81
    for (let i = 0; i < active; ) {
      const p = pool[i]
      // Older samples in this emission interval already have a short
      // flight. Advance by their actual ages rather than a whole frame.
      const step = p.first >= 0 ? p.first : dt
      p.first = -1
      p.age += step
      p.x += p.vx * step
      p.z += p.vz * step
      p.y += (p.vy - grav * 0.5 * step) * step
      p.vy -= grav * step
      const h = groundAt(bed, p.x, p.z, true)
      let done = p.age >= p.life || h < -900
      if (p.y < h + 0.009 && !done) {
        const vn = p.vx * p.nx + p.vy * p.ny + p.vz * p.nz
        p.y = h + 0.01
        if (vn < 0) {
          if (p.hit || vn > -0.7) done = true
          p.hit = true
          // Shed most normal energy on the first impact. Only one short
          // skip is allowed, retaining a downslope component.
          p.vx = 0.55 * p.vx - 0.83 * vn * p.nx
          p.vz = 0.55 * p.vz - 0.83 * vn * p.nz
          p.vy = 0.55 * p.vy - 0.83 * vn * p.ny
          p.r *= 0.76
          p.life = Math.min(p.life, p.age + 0.148)
        }
      }
      if (done) {
        pool[i] = pool[--active]
        pool[active] = p
        continue
      }
      const k = i++ * 5,
        x = p.x,
        z = p.z,
        y = p.y
      const r = p.r * sat((p.life - p.age) * 12)
      const a = p.fx * r,
        b = p.fz * r
      const top = light * p.c * (0.68 + 0.34 * sat(sun.y + 0.4))
      const e = (sun.x * p.fx + sun.z * p.fz) * 0.26
      const c = (sun.x * p.fz - sun.z * p.fx) * 0.26
      const alpha =
        (0.6 + 0.14 * p.c) *
        sat((p.life - p.age) * 6) *
        sat((p.y - h + 0.024) * 11)
      pos.setXYZ(k, x + 0.21 * b, y + 0.84 * r, z - 0.21 * a)
      pos.setXYZ(k + 1, x + 1.27 * a, y, z + 1.27 * b)
      pos.setXYZ(k + 2, x - 0.68 * a + b, y + 0.13 * r, z - 0.68 * b - a)
      pos.setXYZ(k + 3, x - 0.71 * a - b, y - 0.11 * r, z - 0.71 * b + a)
      pos.setXYZ(k + 4, x - 0.18 * b, y - 0.61 * r, z + 0.18 * a)
      colour(k, top * 1.25, alpha, pigment)
      colour(k + 1, top * (0.59 + e), alpha, pigment)
      colour(k + 2, top * (0.62 + c - 0.48 * e), alpha, pigment)
      colour(k + 3, top * (0.53 - c - 0.48 * e), alpha, pigment)
      colour(k + 4, top * 0.21, alpha, pigment)
    }
    geo.setDrawRange(0, active * 18)
    mesh.visible = active > 0
    uploadPrefix(pos, active * 5)
    uploadPrefix(rgba, active * 5)
  }
  function colour(k, v, a, p) {
    rgba.setXYZW(k, v * p.r, v * p.g, v * p.b, a)
  }
  return { clear, launch, update, mesh }
}
