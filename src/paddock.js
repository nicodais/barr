import * as T from 'three/webgpu'
import { kit, label } from './parts.js'

export function signage(c, course, name) {
  c.save()
  const accent = course.accent || '#e94917'
  const ink = c.createLinearGradient(0, 0, 0, 320)
  ink.addColorStop(0, '#23262c')
  ink.addColorStop(0.58, '#101319')
  ink.addColorStop(1, '#171921')
  c.fillStyle = ink
  c.fillRect(0, 0, 2048, 320)
  c.fillStyle = accent
  c.fillRect(0, 308, 2048, 12)
  for (const i of [0, 1]) {
    c.save()
    c.translate(i ? 2048 : 0, 0)
    c.scale(i ? -1 : 1, 1)
    for (let k = 0; k < 12; k++) {
      c.fillStyle = k < 4 ? accent : k % 2 ? '#37373a' : '#555252'
      c.beginPath()
      c.moveTo(k * 43 - 102, -1)
      c.lineTo(k * 43 - 80, -1)
      c.lineTo(k * 43 + 52, 320)
      c.lineTo(k * 43 + 30, 320)
      c.fill()
    }
    c.restore()
  }
  c.fillStyle = accent
  for (let i = 0; i < 3; i++) {
    const x = 484 + i * 55
    c.beginPath()
    c.moveTo(x, 184)
    c.lineTo(x + 38, 184)
    c.lineTo(x + 94, 51)
    c.lineTo(x + 56, 51)
    c.fill()
  }
  c.fillStyle = '#fff5df'
  c.textBaseline = 'middle'
  c.textAlign = 'center'
  c.font = 'italic 1000 190px Arial, sans-serif'
  c.strokeStyle = c.fillStyle
  c.lineWidth = 5
  c.strokeText('SHAMAL', 1123, 130)
  c.fillText('SHAMAL', 1123, 130)
  c.fillStyle = '#ead7bc'
  c.font = 'bold 51px Arial, sans-serif'
  c.fillText(
    name.toUpperCase().split('').join(' ') +
      '     /     ' +
      (course.stageId >= 0 ? 'DESERT TOUR' : 'DERBY'),
    1024,
    259,
    1080,
  )
  for (let x = 2; x < 2048; x += 7) {
    c.fillStyle = 'rgba(0,0,0,.075)'
    c.fillRect(x, 0, 1.5, 318)
  }
  c.restore()
}
export function paddock(course, g, local) {
  const origin = course.at(0, 0)
  const root = new T.Group()
  root.name = 'Starting gantry'
  root.position.set(origin.x, g.groundAt(origin.x, origin.z), origin.z)
  root.rotation.y = Math.atan2(origin.fx, origin.fz)
  const accent = course.accent
  const lamps = new T.MeshStandardMaterial({
    color: 0x4b1d0a,
    emissive: 0xff5017,
    emissiveIntensity: 1.12,
  })
  const K = kit(),
    steel = 0x8c8985,
    graphite = 0x252628
  for (let s of [-1, 1]) {
    for (let z of [-0.64, 0.64]) {
      for (let y of [8.1, 10.96]) {
        K.tube('alloy', steel, [11.88 * s, y, z], [18.54 * s, y, z], 0.108)
      }
      for (let i = 0; i < 5; i++) {
        const x = (12.1 + i * 1.244) * s
        K.tube(
          'alloy',
          steel,
          [x, i % 2 ? 8.1 : 10.96, z],
          [x + 1.244 * s, i % 2 ? 10.96 : 8.1, z],
          0.075,
        )
      }
      for (let k = 0; k < 8; k++) {
        const y = 1.28 + k * 1.15
        K.tube(
          'alloy',
          graphite,
          [s * 17.12, y, z],
          [s * 18.49, y + 1.15, z],
          0.064,
        )
        K.tube(
          'alloy',
          steel,
          [s * 18.49, y, z],
          [s * 17.12, y + 1.15, z],
          0.054,
        )
      }
    }
    K.box('black', graphite, [s * 12.09, 9.55, 0], [0.34, 3.54, 1.6])
    K.box('paint', accent, [s * 12.07, 9.55, -0.82], [0.155, 3.47, 0.08])
    K.box('black', graphite, [s * 17.81, 3.77, -0.84], [1.92, 4.03, 0.17])
    for (let i = 0; i < 4; i++) {
      const x = s * 17.81,
        y = 2.39 + i * 0.88
      K.tube('alloy', 0x171717, [x, y, -0.88], [x, y, -1.087], 0.39, 0.385, 20)
      K.tube(lamps, 0xffffff, [x, y, -1.087], [x, y, -1.099], 0.281, 0.281, 20)
    }
    // Mesh fencing, tension cables and bolted fascia along each grandstand.
    for (let i = 0; i <= 17; i++) {
      const z = i * 4 - 34
      K.tube(
        'alloy',
        graphite,
        [20.87 * s, -0.48, z],
        [20.87 * s, 2.9, z],
        0.046,
      )
      K.tube('alloy', steel, [20.87 * s, 2.9, z], [20.54 * s, 3.39, z], 0.036)
      if (i < 17) {
        K.box(
          'black',
          i % 2 ? 0x262526 : 0x373636,
          [20.82 * s, 0.52, z + 2],
          [0.141, 1.34, 3.98],
        )
        K.box('paint', accent, [20.73 * s, 1.078, z + 2], [0.07, 0.102, 3.99])
      }
    }
    for (let y of [1.19, 2.84, 3.4])
      K.tube(
        'alloy',
        steel,
        [s * (y > 3 ? 20.54 : 20.87), y, -34],
        [s * (y > 3 ? 20.54 : 20.87), y, 34],
        0.031,
      )
    for (let z = -30; z < 31; z += 10) {
      for (let x of [23, 29])
        K.tube(
          'alloy',
          graphite,
          [s * x, 4.26, z - 4],
          [s * x, 2.5, z - 1.2],
          0.06,
        )
      K.box('paint', accent, [s * 21.96, 4.45, z], [0.153, 0.137, 9.88])
    }
    const fence = label(64, 64, (c) => {
      c.lineWidth = 2
      c.strokeStyle = 'rgba(69,70,74,.85)'
      c.beginPath()
      c.moveTo(0, 0)
      c.lineTo(64, 64)
      c.moveTo(0, 64)
      c.lineTo(64, 0)
      c.stroke()
    })
    fence.wrapS = fence.wrapT = T.RepeatWrapping
    fence.repeat.set(260, 7)
    const mat = new T.MeshBasicMaterial({
      map: fence,
      transparent: true,
      side: T.DoubleSide,
      depthWrite: false,
    })
    K.add(
      mat,
      0xffffff,
      new T.PlaneGeometry(68, 1.75),
      [s * 20.87, 2, 0],
      [0, s * 1.570796, 0],
    )
  }
  for (const y of [7.81, 11.3])
    K.box('alloy', steel, [0, y, 0], [24.39, 0.095, 1.611])
  for (let x = -9; x <= 9; x += 3) {
    K.box('alloy', graphite, [x, 7.69, -0.29], [0.705, 0.219, 0.46])
    K.box(
      'lens',
      0xfff4c6,
      [x, 7.621, -0.511],
      [0.568, 0.132, 0.064],
      0,
      [-0.57, 0, 0],
    )
  }
  K.finish(root, 'Rigging')
  local.add(root)
  return () => {
    const go = g.vehicle.telemetry.speedKph > 1.2 || g.lap?.lap > 0
    lamps.emissive.setHex(go ? 0x1dffa8 : 0xff5017)
  }
}

// Filter the race furniture before it is uploaded. Keep all anchor transforms,
// including the steep bank rotation, independently of the low-poly colliders.
export function circuitProps(group, batch, matrices, colours) {
  const walls = [],
    fabric = [],
    posts = [],
    scale = new T.Vector3()
  let count = 0
  matrices.forEach((matrix, i) => {
    scale.setFromMatrixScale(matrix)
    if (Math.abs(scale.x - 0.82) < 0.001 && Math.abs(scale.y - 1.56) < 0.001)
      walls.push(i)
    else if (
      Math.abs(scale.x - 1.08) < 0.001 &&
      Math.abs(scale.y - 4.2) < 0.001
    )
      fabric.push(i)
    else if (
      Math.abs(scale.x - 0.085) < 0.001 &&
      Math.abs(scale.y - 6.8) < 0.001
    )
      posts.push(i)
    else {
      batch.setMatrixAt(count, matrix)
      batch.setColorAt(count, colours[i])
      count++
    }
  })
  batch.count = count
  batch.name = 'Rally infrastructure'
  batch.material.roughness = 0.62
  batch.material.metalness = 0.14
  batch.castShadow = true
  const add = (name, ids, geo, mat) => {
    if (!ids.length) return
    const props = new T.InstancedMesh(geo, mat, ids.length)
    props.name = name
    ids.forEach((id, i) => {
      props.setMatrixAt(i, matrices[id])
      props.setColorAt(
        i,
        colours[id]
          .clone()
          .multiplyScalar(0.83 + 0.17 * Math.sin(i * 78.3) ** 2),
      )
    })
    props.castShadow = true
    props.receiveShadow = true
    group.add(props)
    return props
  }
  if (walls.length) {
    // Cross section of a moulded jersey barrier. Turned top edge and
    // stepped foot, with the original outer width and collision envelope.
    const contour = [
      [-0.49, -0.5],
      [0.49, -0.5],
      [0.49, -0.102],
      [0.485, -0.069],
      [0.329, 0.112],
      [0.261, 0.473],
      [0.219, 0.5],
      [-0.219, 0.5],
      [-0.261, 0.473],
      [-0.329, 0.112],
      [-0.485, -0.069],
      [-0.49, -0.102],
    ]
    const shape = new T.Shape(contour.map((a) => new T.Vector2(...a)))
    const geo = new T.ExtrudeGeometry(shape, {
      depth: 0.974,
      steps: 1,
      bevelThickness: 0.011,
      bevelSize: 0.009,
      bevelSegments: 1,
    })
    geo.translate(0, 0, -0.487)
    const p = geo.attributes.position,
      uv = geo.attributes.uv
    for (let i = 0; i < p.count; i++)
      uv.setXY(i, 0.5 + p.getZ(i) + p.getX(i) * 0.01, p.getY(i) + 0.5)
    const finish = label(1024, 384, (c, w, h) => {
      const grad = c.createLinearGradient(0, 0, 0, h)
      ;[
        '#fffaf2',
        '#e2dcd4',
        '#dad7d3',
        '#c1a78f',
        '#9f8067',
        '#5c4836',
      ].forEach((col, i) => grad.addColorStop(i / 5, col))
      c.fillStyle = grad
      c.fillRect(0, 0, w, h)
      let seed = 623791
      const rnd = () =>
        (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
      for (let i = 0; i < 17000; i++) {
        const y = rnd(),
          x = rnd()
        c.fillStyle = i % 2 ? 'rgba(31,25,24,.18)' : 'rgba(246,227,206,.17)'
        c.fillRect(w * x, h * y, 0.45 + rnd() ** 5 * 8, 1 + rnd() * 2)
      }
      for (let i = 0; i < 195; i++) {
        const x = w * rnd(),
          y = 69 + 190 * rnd()
        c.strokeStyle = 'rgba(44,37,33,' + (0.04 + 0.4 * rnd()) + ')'
        c.lineWidth = 0.5 + 3 * rnd()
        c.beginPath()
        c.moveTo(x, y)
        c.lineTo(x + 96 * rnd(), y + 2 - 4 * rnd())
        c.stroke()
      }
      for (let x of [71, 306, 542, 777]) {
        c.fillStyle = '#5a514780'
        c.fillRect(x, 45, 104, 9)
        c.fillRect(x, 62, 104, 3)
        c.fillStyle = '#fff9ebbd'
        c.fillRect(x, 55, 104, 3)
      }
      for (let x of [25, 998]) {
        c.fillStyle = '#3d3b38'
        c.fillRect(x - 8, 10, 16, 79)
        c.fillStyle = '#a8a6a0'
        c.fillRect(x - 6, 13, 12, 63)
        c.fillStyle = '#fff'
        c.fillRect(x - 5, 23, 10, 45)
      }
    })
    const mat = new T.MeshStandardMaterial({
      map: finish,
      roughness: 0.76,
      metalness: 0.035,
    })
    mat.addEventListener('dispose', () => finish.dispose())
    add('Cast barriers', walls, geo, mat)
  }
  if (fabric.length) {
    const g = new T.PlaneGeometry(1, 1, 8, 16),
      p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i)
      p.setZ(i, Math.sin(10 * y + 3 * x) * 1.22 + Math.sin(21 * y - x) * 0.41)
      p.setX(
        i,
        x * (0.65 + 0.315 * Math.cos((y + 0.15) * 2.4)) +
          0.086 * Math.sin(y * 3.8),
      )
    }
    g.computeVertexNormals()
    const tex = label(256, 1024, (c, w, h) => {
      c.fillStyle = '#f5f4f0'
      c.fillRect(0, 0, w, h)
      c.fillStyle = '#393638'
      c.fillRect(0, 0, 12, h)
      c.fillRect(w - 12, 0, 12, h)
      c.translate(52, 936)
      c.rotate(-Math.PI / 2)
      c.fillStyle = '#151820'
      c.font = 'italic 900 142px Barlow, sans-serif'
      c.fillText('SHAMAL', 0, 128, 690)
    })
    const mat = new T.MeshStandardMaterial({
      side: T.DoubleSide,
      map: tex,
      roughness: 0.93,
    })
    mat.addEventListener('dispose', () => tex.dispose())
    add('Woven pennants', fabric, g, mat)
  }
  if (posts.length)
    add(
      'Tapered uprights',
      posts,
      new T.CylinderGeometry(0.29, 0.61, 1, 8),
      new T.MeshStandardMaterial({ roughness: 0.38, metalness: 0.53 }),
    )
}
