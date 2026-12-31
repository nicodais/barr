import {
  Group,
  Object3D,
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
import { footing, interior, groundRevision } from './footing.js'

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
    n * 16,
  )
  const cloth = new BufferGeometry()
  const vertices = new BufferAttribute(
    new Float32Array(n * segments * 4 * 3),
    3,
  ).setUsage(DynamicDrawUsage)
  const colours = new BufferAttribute(
    new Uint8Array(vertices.array.length),
    3,
    true,
  )
  // Four corners per stripe keep the edges of the bands sharp. Every
  // flag has the same pattern even as collected flags leave the batch.
  const indices = new Uint16Array(n * segments * 6)
  const ink = new Color()
  for (let i = 0; i < n * segments; i++) {
    const k = i % segments,
      p = 4 * i
    const accent = k === 3 || k === 6 || k === 9
    ink.set(accent ? 0xffe9bc : k < 2 || k > 13 ? 0x202128 : 0xff5514)
    indices.set([p, p + 2, p + 1, p + 2, p + 3, p + 1], 6 * i)
    for (let j = 0; j < 4; j++) colours.setXYZ(p + j, ink.r, ink.g, ink.b)
  }
  cloth.setIndex(new BufferAttribute(indices, 1))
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
  const dummy = new Object3D()
  // Only the five supports of an uncollected flag matter. Sample a
  // distant tile when it appears, then follow the driving triangles.
  const supports = spots.map(({ x, z }) =>
    Array.from({ length: 5 }, (_, i) => {
      const a = (i - 1) * Math.PI * 0.5 + Math.PI * 0.25
      const px = i ? x + Math.sin(a) * 7 : x,
        pz = i ? z + Math.cos(a) * 7 : z
      const cx = Math.floor(px / 128),
        cz = Math.floor(pz / 128)
      return {
        x: px,
        z: pz,
        cx,
        cz,
        key: cx + ',' + cz,
        inside: interior(px, pz),
      }
    }),
  )
  function shifted(run) {
    let moved = false
    for (let i = 0; i < n; i++) {
      if (run.has(i)) continue
      for (const p of supports[i]) {
        const tile = g.terrain.chunks.get(p.key)
        const version = groundRevision(tile, p.inside)
        if (tile?.mesh && p.version === version) continue
        p.version = version
        const y = tile?.mesh
          ? footing(g, p.x, p.z)
          : (g.terrain.distant?.height?.(p.cx, p.cz, p.x, p.z) ??
            (p.floor ??= g.groundAt(p.x, p.z)))
        if (p.y !== y) {
          p.y = y
          moved = true
        }
      }
    }
    return moved
  }
  let last = -1,
    revision,
    ring,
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
    instances = 0
    if (spots[n - 1].gold) {
      // The last visible windsock changes slots when a red flag is taken.
      // Repaint its stripes only when rebuilding the post batch.
      const count = spots.reduce((sum, _, i) => sum + Number(!run.has(i)), 0)
      for (let i = 0; i < count * segments; i++) {
        const k = i % segments,
          gold = !run.has(n - 1) && i >= (count - 1) * segments
        ink.set(
          k < 2 || k > 13
            ? 0x202128
            : gold
              ? 0xffcc17
              : k === 3 || k === 6 || k === 9
                ? 0xffe9bc
                : 0xff5514,
        )
        for (let j = 0; j < 4; j++)
          colours.setXYZ(i * 4 + j, ink.r, ink.g, ink.b)
      }
      colours.needsUpdate = true
    }
    for (let i = 0; i < n; i++) {
      if (run.has(i)) continue
      const { x, z } = spots[i]
      const y = (bases[i] = supports[i][0].y)
      post(x, y - 0.9, z, 8.7, 0.083, 0x303337)
      post(x, y + 0.1, z, 1.22, 0.166, 0xf06114)
      post(x, y + 1.31, z, 0.19, 0.17, 0xffefce)
      post(x, y + 7.78, z, 0.19, 0.112, 0xffdc8f)
      for (let k = 0; k < 4; k++) {
        const { x: px, z: pz, y: base } = supports[i][k + 1]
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
    const collected = last !== run.found
    const check =
      collected ||
      revision !== g.terrain.revision ||
      ring !== g.terrain.distant?.version
    const changed = check && (shifted(run) || collected)
    if (check) {
      last = run.found
      revision = g.terrain.revision
      ring = g.terrain.distant?.version
    }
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
      // Evaluate the two waves once per column and share the same
      // physical edge with the adjacent stripe.
      for (let k = 0; k <= segments; k++) {
        const u = k / segments,
          h = 0.5 * (2.49 - 1.86 * u)
        const px = x + u * 4.37
        const py = y + 6.41 - 0.76 * u + 0.148 * u * Math.sin(phase - 3.6 * u)
        const pz = z + u * 1.94 + Math.sin(u * 7.2 - phase) * 0.38 * u
        const lean = 0.075 * h * u
        for (let j = 0; j < (k > 0 && k < segments ? 2 : 1); j++) {
          vertices.setXYZ(p++, px, py - h, pz - lean)
          vertices.setXYZ(p++, px, py + h, pz + lean)
        }
      }
    }
    cloth.setDrawRange(0, (p / 4) * 6)
    vertices.needsUpdate = true
    cloth.computeVertexNormals()
  }
  return { group, update }
}
