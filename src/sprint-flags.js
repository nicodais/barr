import {
  BufferGeometry,
  BufferAttribute,
  DynamicDrawUsage,
  CanvasTexture,
  SRGBColorSpace,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  CylinderGeometry,
  MeshStandardMaterial,
  Object3D,
  InstancedMesh,
  Vector3,
  Color,
} from 'three/webgpu'
import { footing } from './footing.js'

// A single atlas and patch of cloth for the last, current and upcoming
// gates. Paint both faces so that a missed gate is easy to spot on return.
function atlas() {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 512
  const ctx = c.getContext('2d')
  for (let k = 0; k < 4; k++) {
    ctx.save()
    ctx.translate(k * 128, 0)
    ctx.beginPath()
    ctx.rect(0, 0, 128, 512)
    ctx.clip()
    const base = ['#ff5214', '#f4ece0', '#087864', '#ff5b19'][k]
    ctx.fillStyle = base
    ctx.fillRect(0, 0, 128, 512)
    const dark = k === 1 ? '#ce4716' : '#190f13'
    ctx.fillStyle = dark
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(128, 0)
    ctx.lineTo(128, 109)
    ctx.lineTo(0, 75)
    ctx.fill()
    if (k === 3) {
      for (let i = 0; i < 6; i++)
        for (let j = 0; j < 5; j++) {
          ctx.fillStyle = (i + j) % 2 === 0 ? '#f6efe3' : '#1f1b19'
          ctx.fillRect(j * 26, i * 26, 26, 26)
        }
    } else {
      ctx.fillStyle = '#fff5e6'
      for (let i = 0; i < 3; i++) {
        const a = 19 + i * 26
        ctx.beginPath()
        ctx.moveTo(a, 64)
        ctx.lineTo(a + 16, 64)
        ctx.lineTo(a + 39, 26)
        ctx.lineTo(a + 23, 26)
        ctx.fill()
      }
    }
    ctx.save()
    ctx.translate(90, 411)
    ctx.rotate(-Math.PI / 2)
    ctx.font = 'italic 900 64px Barlow, sans-serif'
    ctx.fillStyle = k === 1 ? '#231914' : '#fff5ed'
    ctx.fillText('SHAMAL', 0, 0, 246)
    ctx.restore()
    for (let j = 0; j < 3; j++) {
      ctx.fillStyle = j === 0 ? '#141415' : j === 1 ? base : '#fff7ef'
      ctx.beginPath()
      ctx.moveTo(0, 418 + j * 17)
      ctx.lineTo(128, 464 + j * 17)
      ctx.lineTo(128, 512)
      ctx.lineTo(0, 512)
      ctx.fill()
    }
    for (const x of [4, 120]) {
      ctx.fillStyle = '#1818174f'
      ctx.fillRect(x, 0, 3, 512)
      ctx.fillStyle = '#fffae868'
      ctx.fillRect(x + 3, 0, 1, 512)
    }
    ctx.restore()
  }
  const map = new CanvasTexture(c)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 2
  return map
}

export function sprintFlags(g) {
  const n = 6,
    w = 6,
    h = 16,
    stride = (w + 1) * (h + 1)
  const geo = new BufferGeometry()
  const attr = (size) =>
    new BufferAttribute(new Float32Array(n * stride * size), size).setUsage(
      DynamicDrawUsage,
    )
  const xyz = attr(3),
    uv = attr(2),
    ink = attr(3)
  geo.setAttribute('position', xyz)
  geo.setAttribute('uv', uv)
  geo.setAttribute('color', ink)
  const triangles = []
  for (let f = 0; f < n; f++)
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const a = f * stride + j * (w + 1) + i,
          b = a + w + 1
        triangles.push(a, b, a + 1, a + 1, b, b + 1)
      }
  geo.setIndex(triangles)
  const flags = new Mesh(
    geo,
    new MeshBasicMaterial({
      map: atlas(),
      vertexColors: true,
      side: DoubleSide,
    }),
  )
  const pole = new InstancedMesh(
    new CylinderGeometry(0.043, 0.067, 1, 7),
    new MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.68,
      metalness: 0.16,
    }),
    n * 4,
  )
  pole.instanceMatrix.setUsage(DynamicDrawUsage)
  const parts = [flags, pole]
  for (const mesh of parts) {
    mesh.visible = false
    mesh.frustumCulled = false
    g.rig.scene.add(mesh)
  }
  flags.name = 'Sprint · pennants'
  pole.name = 'Sprint · standards'
  const stem = new Object3D(),
    tint = new Color(),
    normal = new Vector3()
  let course,
    index,
    revision,
    frame = 0,
    count = 0
  const banks = Array.from({ length: n }, () => ({}))
  function hide() {
    g.gatePosts = null
    flags.visible = pole.visible = false
    index = null
  }
  function seat(run) {
    course = run.course
    index = run.index
    revision = g.terrain.revision
    count = 0
    let p = 0
    for (const rank of [0, 1, -1]) {
      const k = index + rank
      const gate = course.gates[k]
      if (!gate) continue
      const { x, z, r, dx, dz } = gate
      const band =
        rank === 0
          ? k === course.gates.length - 1
            ? 3
            : 0
          : rank === 1
            ? 1
            : 2
      for (const s of [-1, 1]) {
        const xo = x + dz * r * s,
          zo = z - dx * r * s
        const y = footing(g, xo, zo, normal)
        const b = banks[count++]
        Object.assign(b, {
          x: xo,
          z: zo,
          y,
          dx,
          dz,
          s,
          seed: xo * 0.243 + zo * 0.711,
          band,
        })
        function shaft(start, end, radius, color) {
          stem.position.set(xo, y + (start + end) * 0.5, zo)
          stem.scale.set(radius, end - start, radius)
          stem.updateMatrix()
          pole.setMatrixAt(p, stem.matrix)
          pole.setColorAt(p++, tint.setHex(color))
        }
        shaft(-0.85, 5.41, 1, 0x211e1c)
        shaft(-0.28, 0.83, 3.05, 0xe64418)
        shaft(0.57, 0.76, 3.24, 0xffffe8)
        shaft(5.32, 5.48, 1.66, 0xff6528)
      }
    }
    g.gatePosts = banks.slice(0, count)
    geo.setDrawRange(0, count * w * h * 6)
    pole.count = p
    pole.instanceMatrix.needsUpdate = pole.instanceColor.needsUpdate = true
    for (let k = 0; k < count; k++) {
      const { s, band } = banks[k]
      for (let j = 0; j <= h; j++)
        for (let i = 0; i <= w; i++) {
          const p = k * stride + j * (w + 1) + i
          uv.setXY(
            p,
            (band + 0.036 + (s > 0 ? 1 - i / w : i / w) * 0.928) / 4,
            0.014 + (0.972 * j) / h,
          )
        }
    }
    uv.needsUpdate = true
  }
  function update(run, dt) {
    if (!run || run.done) return hide()
    const changed =
      index !== run.index ||
      course !== run.course ||
      revision !== g.terrain.revision
    if (changed) seat(run)
    flags.visible = pole.visible = true
    frame += dt
    if (!changed && frame < 1 / 30) return
    frame = 0
    const t = g.chase.reducedMotion ? 0 : g.terrain.surface.time
    const day = 0.31 + 0.81 * Math.min(1, Math.max(0, g.sunDir.y * 3 + 0.42))
    for (let k = 0; k < count; k++) {
      const { s, x, y, z, dx, dz, seed } = banks[k]
      for (let j = 0; j <= h; j++) {
        const v = j / h,
          a = v * 7.4 + seed - 2.5 * t
        const bend = Math.sin(a) * 0.048 * v
        const shape = 1.28 - 0.16 * (1 - v) - 0.33 * v ** 12
        for (let i = 0; i <= w; i++) {
          const u = i / w,
            p = k * stride + j * (w + 1) + i
          const ripple = u * 4.2 + a
          const flap = Math.sin(ripple) * u * 0.15
          const side = s * (u * shape + 0.048)
          const along = flap + bend + u * 0.21
          xyz.setXYZ(
            p,
            x + dz * side + dx * along,
            y + 1.08 + v * 4.24 - u * 0.151 + flap * 0.24,
            z - dx * side + dz * along,
          )
          const b = day * (0.93 + 0.142 * Math.cos(ripple) + 0.094 * v)
          ink.setXYZ(p, b, b * 0.947, b * 0.87)
        }
      }
    }
    xyz.needsUpdate = ink.needsUpdate = true
  }
  return { update, hide }
}
