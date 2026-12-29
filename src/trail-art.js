import {
  Group,
  Object3D,
  Vector3,
  Color,
  CylinderGeometry,
  MeshStandardMaterial,
  InstancedMesh,
  DoubleSide,
  BufferGeometry,
  BufferAttribute,
  DynamicDrawUsage,
  Mesh,
} from 'three/webgpu'
import { footing } from './footing.js'

// A survey mast in the centre, four low boundary stakes and an amber
// windsock. Two draws for the entire hunt. No per-beacon textures or lights.
export function trailArt(g, spots) {
  const group = new Group()
  group.name = 'Trail Hunt'
  const n = spots.length,
    segments = 16
  const body = new InstancedMesh(
    new CylinderGeometry(0.91, 1, 1, 8),
    new MeshStandardMaterial({ roughness: 0.57, metalness: 0.18 }),
    n * 18,
  )
  const cloth = new BufferGeometry()
  const vertices = new BufferAttribute(
    new Float32Array(n * segments * 6 * 3),
    3,
  ).setUsage(DynamicDrawUsage)
  const colours = new BufferAttribute(
    new Float32Array(vertices.array.length),
    3,
  )
  cloth.setAttribute('position', vertices)
  cloth.setAttribute('color', colours)
  const fabric = new Mesh(
    cloth,
    new MeshStandardMaterial({
      roughness: 0.96,
      metalness: 0,
      vertexColors: true,
      side: DoubleSide,
    }),
  )
  fabric.frustumCulled = body.frustumCulled = false
  group.add(body, fabric)
  g.rig.scene.add(group)
  const dummy = new Object3D(),
    ink = new Color(),
    normal = new Vector3()
  let last = -1,
    revision,
    age = 0,
    instances = 0
  const bases = new Float32Array(n)
  function post(x, y, z, h, r, color) {
    dummy.position.set(x, y + h * 0.5, z)
    dummy.scale.set(r, h, r)
    dummy.updateMatrix()
    body.setMatrixAt(instances, dummy.matrix)
    body.setColorAt(instances++, ink.set(color))
  }
  function survey(run) {
    last = run.found
    revision = g.terrain.revision
    instances = 0
    for (let i = 0; i < n; i++) {
      if (run.has(i)) continue
      const { x, z } = spots[i]
      const y = (bases[i] = footing(g, x, z, normal))
      post(x, y - 0.9, z, 8.7, 0.083, 0x303337)
      post(x, y + 0.1, z, 1.22, 0.166, 0xf06114)
      post(x, y + 1.31, z, 0.19, 0.17, 0xffefce)
      post(x, y + 7.78, z, 0.19, 0.112, 0xffdc8f)
      for (let k = 0; k < 4; k++) {
        const a = k * Math.PI * 0.5 + 0.785
        const px = x + Math.sin(a) * 7,
          pz = z + Math.cos(a) * 7
        const base = footing(g, px, pz, normal)
        post(px, base - 0.43, pz, 0.96, 0.092, 0x25252b)
        post(px, base + 0.53, pz, 0.35, 0.098, 0xf55619)
        post(px, base + 0.88, pz, 0.15, 0.098, 0xffedb9)
      }
    }
    body.count = instances
    body.instanceMatrix.needsUpdate = true
    if (body.instanceColor) body.instanceColor.needsUpdate = true
  }
  function update(run, dt, sampleTime) {
    group.visible = !run.done
    if (run.done) return
    age += dt
    const changed = last !== run.found || revision !== g.terrain.revision
    if (changed) survey(run)
    if (!changed && (age < 1 / 24 || g.chase.reducedMotion)) return
    age = 0
    const time = g.chase.reducedMotion
      ? 0
      : (sampleTime ?? g.terrain.surface.time)
    let p = 0
    for (let i = 0; i < n; i++) {
      if (run.has(i)) continue
      const { x, z } = spots[i],
        y = bases[i]
      const phase = 2.6 * time + i * 5
      for (let k = 0; k < segments; k++) {
        const accent = k === 3 || k === 6 || k === 9
        ink.set(accent ? 0xffe9bc : k < 2 || k > 13 ? 0x202128 : 0xff5514)
        for (let j = 0; j < 6; j++) {
          const high = j === 2 || j === 4 || j === 5
          const u = (k + (j === 1 || j === 4 || j === 3 ? 1 : 0)) / segments
          const h = (high ? 0.5 : -0.5) * (2.49 - 1.86 * u)
          const offset = Math.sin(u * 7.2 - phase) * 0.38 * u
          vertices.setXYZ(
            p,
            x + u * 4.37,
            y + 6.41 + h - 0.76 * u + 0.148 * u * Math.sin(phase - 3.6 * u),
            z + u * 1.94 + offset + 0.075 * h * u,
          )
          if (changed) colours.setXYZ(p, ink.r, ink.g, ink.b)
          p++
        }
      }
    }
    cloth.setDrawRange(0, p)
    vertices.needsUpdate = true
    if (changed) {
      colours.needsUpdate = true
      cloth.computeVertexNormals()
    }
  }
  return { group, update }
}
