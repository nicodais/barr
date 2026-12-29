import {
  BufferGeometry,
  BufferAttribute,
  Color,
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  InstancedMesh,
  Quaternion,
  Vector3,
  CanvasTexture,
  SRGBColorSpace,
  DataTexture,
  NearestFilter,
} from 'three/webgpu'

const size = 13
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const bodyPaint = ['#c45120', '#c3cbd1', '#ffb312']

// Single-material exports of the actual game bodies. The binary data
// stays compressed until the player chooses a race with opponents.
export function readGrid(raw) {
  const data = new DataView(raw)
  if (data.getUint32(0) !== 0x52414345) throw Error('Invalid grid')
  let i = 4,
    list = []
  const index = () => {
    const n = data.getUint16(i, true)
    i += 2
    return n
  }
  for (let kind = 0; kind < 3; kind++) {
    const count = index(),
      length = index()
    const wheels = Array.from({ length: 4 }, () => {
      const v = new Vector3(
        data.getFloat32(i, true),
        data.getFloat32(i + 4, true),
        data.getFloat32(i + 8, true),
      )
      i += 12
      return v
    })
    const p = new Float32Array(count * 3),
      n = new Float32Array(count * 3),
      c = new Float32Array(count * 3)
    const uv = new Float32Array(count * 2)
    const indices = new Uint16Array(length)
    const paint = new Color(bodyPaint[kind])
    const tint = new Color()
    for (let j = 0; j < count; j++, i += size) {
      const k = j * 3,
        group = data.getUint8(i + 12)
      for (let b = 0; b < 3; b++) {
        p[k + b] = data.getInt16(i + b * 2, true) / 4096
        n[k + b] = data.getInt8(i + 6 + b) / 127
        c[k + b] = (data.getUint8(i + 9 + b) / 255) ** 2
      }
      uv[j * 2] = 0.012
      uv[j * 2 + 1] = 0.019
      const [x, y, z] = [p[k], p[k + 1], p[k + 2]]
      if (group === 1) {
        // Side stripes extend across the doors. The rest of the atlas
        // is uniform enamel, including roof, bonnet and rear hatch.
        const side =
          Math.abs(x) > (kind === 2 ? 0.46 : 0.77) && Math.abs(n[k]) > 0.63
        if (side) {
          uv[j * 2] = clamp(0.5 - (Math.sign(x) * z) / 5.45, 0.026, 0.976)
          uv[j * 2 + 1] = clamp(0.51 + y / 2.65, 0.231, 0.933)
        } else {
          tint.fromArray(c, k).multiply(paint).toArray(c, k)
        }
      } else if (group === 2) {
        const edge = clamp(y + 0.15)
        tint
          .setRGB(
            0.022 + edge * 0.018,
            0.029 + edge * 0.026,
            0.041 + edge * 0.036,
          )
          .toArray(c, k)
      } else if (group === 7) {
        uv[2 * j] = 2.5 / 32
        uv[2 * j + 1] = 0.5 / 64
      } else if (group === 8) {
        const lens = z < (kind === 2 ? -1.22 : -2.1) && y > -0.26
        if (lens) {
          // Give the large, moulded tail lenses two bright LED bars
          // and a darker centre. The brake strip and buggy lamps remain
          // a single narrow, continuous source.
          if (kind !== 2 && Math.abs(x) > 0.555 && y < 0.395) {
            uv[2 * j] = (11.5 + 18 * clamp((Math.abs(x) - 0.586) / 0.269)) / 32
            uv[2 * j + 1] =
              (0.5 + 10 * clamp((y + (kind === 1 ? 0.145 : 0.075)) / 0.36)) / 64
          } else {
            uv[2 * j] = 5.5 / 32
            uv[2 * j + 1] = 0.5 / 64
          }
        }
        tint.setRGB(lens ? 0.48 : 0.86, 0.009, 0.007).toArray(c, k)
      } else if (group === 3) {
        tint.setRGB(0.91, 0.022, 0.012).toArray(c, k)
      }
    }
    for (let j = 0; j < length; j++) indices[j] = index()
    const geo = new BufferGeometry()
    geo.setAttribute('position', new BufferAttribute(p, 3))
    geo.setAttribute('normal', new BufferAttribute(n, 3))
    geo.setAttribute('color', new BufferAttribute(c, 3))
    geo.setAttribute('uv', new BufferAttribute(uv, 2))
    geo.setIndex(new BufferAttribute(indices, 1))
    geo.computeBoundingSphere()
    list.push({ geo, wheels })
  }
  if (i !== raw.byteLength) throw Error('Unexpected rival model stride')
  return list
}

function paintwork(kind) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, 512, 256)
  ctx.fillStyle = bodyPaint[kind]
  ctx.fillRect(0, 0, 512, 210)
  ctx.save()
  ctx.translate(257, 127)
  ctx.rotate(-0.142)
  ctx.fillStyle = ['#261f22', '#1b304b', '#15131b'][kind]
  ctx.fillRect(-318, -8, 636, 29)
  ctx.fillRect(-318, 25, 636, 4)
  ctx.fillStyle = ['#efcda0', '#4788b2', '#fff'][kind]
  ctx.fillRect(-318, -15, 636, 5)
  ctx.fillStyle = '#fff'
  ctx.font = 'italic bold 13px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('S H A M A L', 91, 10)
  ctx.restore()
  ctx.fillStyle = '#111318'
  ctx.fillRect(192, 93, 61, 57)
  ctx.fillStyle = '#fff'
  ctx.textAlign = 'center'
  ctx.font = 'italic 900 38px sans-serif'
  ctx.fillText(['54', '27', '82'][kind], 222, 137)
  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  return tex
}

// A closed turned tyre, dish, hub and eight inset alloy spokes. Both faces
// are finished. All four suspension and spin poses share one instanced draw.
export function gridTyre() {
  const geo = new BufferGeometry()
  const pos = [],
    norm = [],
    colors = [],
    indices = []
  const tau = Math.PI * 2
  function vertex(x, y, z, nx, ny, nz, tone) {
    pos.push(x, y, z)
    norm.push(nx, ny, nz)
    colors.push(tone, tone * 0.988, tone * 0.97)
  }
  function band(a, r, b, s, tone, count = 24) {
    const dx = b - a,
      dy = s - r,
      length = Math.hypot(dx, dy)
    const start = pos.length / 3
    for (let i = 0; i < count; i++) {
      const k = (i * tau) / count,
        h = Math.cos(k),
        v = Math.sin(k)
      vertex(
        a,
        h * r,
        v * r,
        -dy / length,
        (h * dx) / length,
        (v * dx) / length,
        tone,
      )
      vertex(
        b,
        h * s,
        v * s,
        -dy / length,
        (h * dx) / length,
        (v * dx) / length,
        tone,
      )
      const u = start + 2 * i,
        w = start + 2 * ((i + 1) % count)
      indices.push(u, w, u + 1, w, w + 1, u + 1)
    }
  }
  const profile = [
    [-0.167, 0, 0.136],
    [-0.167, 0.058, 0.06],
    [-0.095, 0.074, 0.039],
    [-0.091, 0.191, 0.023],
    [-0.161, 0.206, 0.266],
    [-0.167, 0.224, 0.19],
    [-0.145, 0.242, 0.027],
    [-0.163, 0.326, 0.021],
    [-0.156, 0.368, 0.014],
    [-0.118, 0.404, 0.019],
    [-0.069, 0.415, 0.014],
  ]
  const cross = profile.concat(
    profile
      .slice()
      .reverse()
      .map(([x, r, t]) => [-x, r, t]),
  )
  for (let i = 0; i < cross.length - 1; i++) {
    const [x, r, t] = cross[i],
      [y, s] = cross[i + 1]
    band(x, r, y, s, t, r < 0.1 ? 16 : 24)
  }
  // Two short bevels per spoke, polished outer face and a recessed centre.
  for (const side of [-1, 1])
    for (let i = 0; i < 8; i++) {
      const a = (i * tau) / 8,
        h = Math.cos(a),
        v = Math.sin(a)
      const start = pos.length / 3
      for (const [w, x, bright, n] of [
        [-0.029, 0.114, 0.046, -0.98],
        [-0.02, 0.16, 0.207, -0.05],
        [0.02, 0.16, 0.168, 0.05],
        [0.029, 0.114, 0.038, 0.98],
      ]) {
        for (const dist of [0.052, 0.21]) {
          const radius = dist === 0.21 ? w * 0.68 : w
          vertex(
            side * x,
            h * dist - v * radius,
            v * dist + h * radius,
            side * Math.sqrt(1 - n * n),
            -v * n,
            h * n,
            bright,
          )
        }
      }
      for (let j = 0; j < 3; j++) {
        const k = start + j * 2
        if (side === 1) indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
        else indices.push(k, k + 2, k + 1, k + 1, k + 2, k + 3)
      }
    }
  for (let i = 0; i < 26; i++) {
    const a = (tau * i) / 26
    const start = pos.length / 3
    for (const [offset, r] of [
      [-0.073, 0.408],
      [-0.041, 0.425],
      [0.041, 0.425],
      [0.073, 0.408],
    ]) {
      for (const x of [-0.128, 0.128]) {
        const b = a + offset + x * (i % 2 ? 0.44 : -0.44)
        const h = Math.cos(b),
          v = Math.sin(b)
        vertex(x, h * r, v * r, 0, h, v, r > 0.42 ? 0.019 : 0.008)
      }
    }
    for (let j = 0; j < 3; j++) {
      const k = start + j * 2
      indices.push(k, k + 2, k + 1, k + 1, k + 2, k + 3)
    }
  }
  geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  geo.setAttribute('normal', new BufferAttribute(new Float32Array(norm), 3))
  geo.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3))
  geo.setIndex(indices)
  return geo
}

export function rivalCar(spec, kind, wheel) {
  const root = new Group()
  root.name = ['Bronze • 54', 'Silver • 27', 'Gold • 82'][kind]
  // The livery leaves its bottom row white for unpainted trim. Map
  // the original light strips to the emissive atlas there. Keep
  // the same material, draw calls and depth behavior in a night race.
  const bulbs = new Uint8Array(32 * 64 * 4)
  const lamp = new DataTexture(bulbs, 32, 64)
  lamp.minFilter = lamp.magFilter = NearestFilter
  let state = -1
  const skin = new MeshStandardMaterial({
    emissive: new Color(4, 4, 4),
    emissiveMap: lamp,
    map: paintwork(kind),
    vertexColors: true,
    roughness: 0.36,
    metalness: 0.24,
    envMapIntensity: 0.49,
    transparent: true,
    depthWrite: true,
  })
  const body = new Mesh(spec.geo, skin)
  const tyre = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.77,
    metalness: 0.19,
    envMapIntensity: 0.24,
    transparent: true,
    depthWrite: true,
  })
  const axles = new InstancedMesh(wheel, tyre, kind === 1 ? 5 : 4)
  if (kind === 1)
    axles.setMatrixAt(
      4,
      new Matrix4()
        .makeRotationY(Math.PI / 2)
        .setPosition(-0.034, 0.449, -2.592),
    )
  axles.frustumCulled = false
  root.add(body, axles)
  const point = new Vector3(),
    q = new Quaternion(),
    spin = new Quaternion()
  const X = new Vector3(1, 0, 0),
    Y = new Vector3(0, 1, 0)
  const local = new Matrix4(),
    scale = new Vector3(1, 1, 1)
  function update(pose, alpha, night = 0) {
    root.visible = alpha > 0.04
    if (!root.visible) return
    const running = Math.round(clamp(night * 1.78) * 208)
    const stop = Math.round(21 + running * 0.147 + 170 * clamp(pose.brake))
    const key = (running << 8) + stop
    if (key !== state) {
      state = key
      bulbs[8] = running
      bulbs[9] = running * 0.88
      bulbs[10] = running * 0.67
      bulbs[20] = stop
      bulbs[21] = stop * 0.014
      bulbs[22] = stop * 0.01
      for (let j = 0; j <= 10; j++)
        for (let i = 0; i <= 18; i++) {
          const k = 4 * (11 + i + j * 32)
          const strip =
            j === 2 ||
            j === 3 ||
            j === 7 ||
            j === 8 ||
            (i >= 16 && j > 2 && j < 8)
          const brightness = strip ? 0.96 : 0.124
          bulbs[k] = stop * brightness
          bulbs[k + 1] = stop * brightness * 0.016
          bulbs[k + 2] = stop * brightness * 0.011
        }
      lamp.needsUpdate = true
    }
    skin.opacity = tyre.opacity = alpha
    root.position.copy(pose.position)
    root.quaternion.copy(pose.rotation)
    for (let i = 0; i < 4; i++) {
      point.copy(spec.wheels[i])
      point.y = pose.heights[i]
      spin.setFromAxisAngle(X, pose.travel / 0.425)
      q.setFromAxisAngle(Y, i < 2 ? pose.steer : 0).multiply(spin)
      axles.setMatrixAt(i, local.compose(point, q, scale))
    }
    axles.instanceMatrix.needsUpdate = true
  }
  return { root, update }
}
