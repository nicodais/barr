import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Mesh,
  MeshBasicMaterial,
  Vector3,
} from 'three/webgpu'
import { groundAt } from './spindrift.js'
import { footing } from './footing.js'
import { uploadPrefix } from './scatter-lod.js'

const sat = (x) => Math.min(1, Math.max(0, x))
const strips = 12 * 14,
  rows = 6,
  cols = 4,
  vertices = strips * rows * cols
const width = [-1, -0.48, 0.48, 1]
const taper = [0.35, 0.84, 1, 1, 0.84, 0.35]

// A single pool for nearby herds, with a soft falloff across the width
// of each shadow. Sample the contact patch first so shadows follow ruts.
// There is no depth target, temporary canvas or per-animal material.
export function herdGround(g) {
  const geo = new BufferGeometry()
  const pos = new BufferAttribute(new Float32Array(vertices * 3), 3).setUsage(
    DynamicDrawUsage,
  )
  const rgba = new BufferAttribute(
    new Uint8Array(vertices * 4),
    4,
    true,
  ).setUsage(DynamicDrawUsage)
  geo.setAttribute('position', pos)
  geo.setAttribute('color', rgba)
  const indices = new Uint16Array(strips * (rows - 1) * (cols - 1) * 6)
  let k = 0
  for (let i = 0; i < vertices; i++) {
    if (i % cols === cols - 1 || Math.floor(i / cols) % rows === rows - 1)
      continue
    indices[k++] = i
    indices[k++] = i + 1
    indices[k++] = i + cols
    indices[k++] = i + 1
    indices[k++] = i + cols + 1
    indices[k++] = i + cols
  }
  geo.setIndex(new BufferAttribute(indices, 1))
  const material = new MeshBasicMaterial({
    transparent: true,
    vertexColors: true,
    depthWrite: false,
    side: DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  })
  material.forceSinglePass = true
  const mesh = new Mesh(geo, material)
  mesh.name = 'Herd shadows'
  mesh.visible = false
  mesh.frustumCulled = false
  mesh.renderOrder = 2
  g.rig.scene.add(mesh)
  const owner = g.camels.coat.geometry
  owner.addEventListener('dispose', function release() {
    owner.removeEventListener('dispose', release)
    mesh.removeFromParent()
    material.dispose()
    geo.dispose()
  })
  const normal = new Vector3()
  function height(x, z) {
    const h = groundAt(g.terrain.surface, x, z, true)
    return h > -900 ? h : footing(g, x, z, normal)
  }
  let count = 0
  function strip(x, z, endX, endZ, r, alpha) {
    if (alpha < 0.012 || count >= vertices) return
    const dx = endX - x,
      dz = endZ - z
    const length = Math.sqrt(dx * dx + dz * dz)
    const ux = length > 0.001 ? dx / length : 1,
      uz = length > 0.001 ? dz / length : 0
    for (let j = 0; j < rows; j++) {
      const along = ((length + 2 * r) * j) / (rows - 1) - r
      const a = j === 0 || j === rows - 1 ? 0 : alpha
      for (let i = 0; i < cols; i++) {
        const across = r * width[i] * taper[j]
        const px = x + ux * along - uz * across,
          pz = z + uz * along + ux * across
        pos.setXYZ(count, px, height(px, pz) + 0.025, pz)
        rgba.setXYZW(
          count,
          0.039,
          0.019,
          0.016,
          i === 0 || i === cols - 1 ? 0 : a,
        )
        count++
      }
    }
  }
  // Work on the packed draw matrices only. Both the coat and dark
  // details follow the same slope without moving collision bodies.
  function seat(animal, body, index, m, offset, distance, grades) {
    if (!animal.group.visible || g.lap || distance >= 58) return
    const gait = animal.gait[index]
    if (gait < 0) return // The impact simulation owns fallen poses.
    const camel = animal === g.camels
    const x = m[offset + 12],
      z = m[offset + 14]
    const fx = m[offset + 8],
      fz = m[offset + 10]
    const left = m[offset],
      across = m[offset + 2]
    const front = camel ? 0.79 : 0.315,
      rear = camel ? -0.72 : -0.385
    const half = camel ? 0.29 : 0.15,
      hip = camel ? 1.67 : 0.86
    const rise = height(x + fx * front, z + fz * front)
    const fall = height(x + fx * rear, z + fz * rear)
    const slope = (rise - fall) / (front - rear)
    const side =
      (height(x + left * half, z + across * half) -
        height(x - left * half, z - across * half)) /
      (2 * half)
    const base = rise - slope * front
    const fade = sat((58 - distance) / 18)
    // Only part of the incline reaches the torso. The gait shader
    // applies the balance at hoof level and blends it out at the hips.
    m[offset + 1] = side * fade * 0.42
    m[offset + 9] = slope * fade * 0.42
    grades.setXY(offset / 16, side * fade * 0.58, slope * fade * 0.58)
    m[offset + 13] += (base - m[offset + 13] - 0.009) * fade
    if (!body || count >= vertices) return

    const light = g.sunDir
    const incidence =
      light.y -
      slope * (fx * light.x + fz * light.z) -
      side * (left * light.x + across * light.z)
    const day = g.rig.sun.castShadow
      ? 0
      : fade *
        sat((light.y - 0.015) * 10) *
        sat((incidence - 0.06) * 6) *
        g.wakeLight.terrain(x, base + hip, z, hip * 0.4)
    const inv = 1 / Math.max(0.19, incidence)
    const sx = -light.x * inv,
      sz = -light.z * inv
    const size = camel ? 1 : 0.48
    // Diffuse skylight under the body survives night and native shadows.
    strip(
      x + fx * rear,
      z + fz * rear,
      x + fx * front,
      z + fz * front,
      0.86 * size,
      0.18 * fade,
    )
    if (day > 0.025) {
      // Three projected masses follow the dimensions of the source meshes.
      const shoulder = camel ? 1.66 : 0.86
      const a = x + sx * shoulder,
        b = z + sz * shoulder
      strip(
        a + fx * rear,
        b + fz * rear,
        a + fx * front,
        b + fz * front,
        0.74 * size,
        0.49 * day,
      )
      if (camel)
        strip(
          a - 0.26 * fx,
          b - 0.26 * fz,
          x - 0.26 * fx + sx * 2.34,
          z - 0.26 * fz + sz * 2.34,
          0.57,
          0.29 * day,
        )
      const head = camel ? 2.38 : 1.39,
        reach = camel ? 1.94 : 0.58
      const projected = head - 0.58 * slope * reach
      const cx = x + fx * reach + sx * projected,
        cz = z + fz * reach + sz * projected
      strip(a + fx * front, b + fz * front, cx, cz, 0.33 * size, 0.44 * day)
      strip(
        cx,
        cz,
        cx + fx * 0.39 * size,
        cz + fz * 0.39 * size,
        0.24 * size,
        0.46 * day,
      )
    }

    const near = sat((36 - distance) / 11)
    if (near === 0) return
    const phase = animal.coat.geometry.attributes.aPhase.array[index]
    const cycle = animal.timeUniform.value * (camel ? 3.1 : 9) + phase
    const swing = Math.sin(Math.sin(cycle) * (camel ? 0.26 : 0.4) * gait) * hip
    const lift = Math.cos(cycle) * gait
    for (let i = 0; i < 4; i++) {
      const sign = i & 1 ? 1 : -1
      const timing = camel || i < 2 ? sign : -sign
      const joint = i < 2 ? front : rear
      const ax = x + left * sign * half + fx * joint,
        az = z + across * sign * half + fz * joint
      const px = ax - fx * swing * timing,
        pz = az - fz * swing * timing
      const load = 1 - 0.85 * sat(lift * timing)
      strip(
        px,
        pz,
        px + fx * 0.06 * size,
        pz + fz * 0.06 * size,
        0.212 * size,
        0.58 * near * load,
      )
      if (day > 0.025)
        strip(
          px,
          pz,
          ax + sx * hip,
          az + sz * hip,
          0.143 * size,
          0.39 * day * near,
        )
    }
  }
  return {
    begin() {
      count = 0
    },
    seat,
    submit() {
      mesh.visible = count > 0
      geo.setDrawRange(0, (count / (rows * cols)) * (rows - 1) * (cols - 1) * 6)
      uploadPrefix(pos, count)
      uploadPrefix(rgba, count)
    },
  }
}
