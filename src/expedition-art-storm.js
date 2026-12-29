import * as T from 'three/webgpu'
import { Batch, clamp, hash, tau } from './expedition-art-mesh.js'

function texture() {
  // An immediate small fallback for partial installs and the first frame.
  const w = 128,
    h = 48,
    values = new Uint8Array(w * h * 4)
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const a = (tau * i) / w,
        v = j / h
      const f =
        0.63 +
        0.104 * Math.sin(3 * a) +
        0.061 * Math.cos(7 * a + v * 2) +
        0.042 * Math.sin(19 * a + v)
      const k = (j * w + i) * 4
      const light = clamp(
        0.25 + v * 0.62 + 0.081 * Math.cos(11 * a - 6 * v) + 0.06 * hash(k),
      )
      values[k] = 255 * light
      values[k + 1] = 215 * light
      values[k + 2] = 173 * light
      values[k + 3] = clamp((f - v + 0.04 * hash(k)) * 8) * 255
    }
  const map = new T.DataTexture(values, w, h)
  map.colorSpace = T.SRGBColorSpace
  map.wrapS = T.RepeatWrapping
  map.magFilter = map.minFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

// Two partially overlapping curved fronts. The lower tumbling foot advances
// past the crest. Both wings reach ahead of the driver so the front reads in
// chase view before the central wall catches up. No camera-space particles.
export function dustFront(site) {
  const { course, g } = site
  const cloth = new T.MeshBasicMaterial({
    map: site.own(texture()),
    transparent: true,
    depthWrite: false,
    fog: false,
    vertexColors: true,
    side: T.DoubleSide,
  })
  cloth.forceSinglePass = true
  site.own(cloth)
  if (typeof window !== 'undefined' && window.shamalAsset) {
    site.load(
      new T.TextureLoader().loadAsync(
        window.shamalAsset('/field/expedition-art-front.webp'),
      ),
      (map) => {
        map.colorSpace = T.SRGBColorSpace
        map.wrapS = T.RepeatWrapping
        cloth.map = site.own(map)
        cloth.needsUpdate = true
      },
      (map) => map.dispose(),
    )
  }
  const n = site.mobile ? 58 : 88,
    rows = site.mobile ? 6 : 9
  const sheet = new Batch(true)
  for (let layer = 0; layer < 2; layer++) {
    for (let i = 0; i <= n; i++) {
      const a = (2 * i) / n - 1,
        edge = clamp((1 - Math.abs(a)) * 9)
      const width = 138 * a
      // A narrow portrait view can still catch the wings at the horizon.
      // Keep the middle 66 metres directly on the measured storm line.
      const lead = 806 * clamp((Math.abs(width) - 33) / 105) ** 1.49
      const variation = 4.2 * Math.sin(16 * a) + 7.8 * Math.cos(8 * a + layer)
      for (let j = 0; j <= rows; j++) {
        const v = j / rows
        const z =
          lead +
          variation * (0.4 + 0.6 * Math.abs(a)) +
          layer * 8 -
          18 +
          Math.sin(v * Math.PI) * 7
        const y = layer ? v * 75 - 29 : v * (211 + 62 * a * a) - 58
        const gain = (0.69 + 0.31 * v) * (layer ? 0.78 : 1)
        const index = sheet.v(
          [width, y, z],
          0xffffff,
          gain,
          1.1 * a + (Math.sign(a) * lead) / 362,
          v,
          (layer ? 0.62 : 0.97) * edge,
        )
        if (i && j)
          sheet.join(index - rows - 2, index - 1, index, index - rows - 1)
      }
    }
  }
  const wall = sheet.mesh(cloth, 'Haboob · rolling dust front')
  wall.renderOrder = 2
  wall.frustumCulled = false
  const { position: p, uv } = wall.geometry.attributes
  uv.setUsage(T.DynamicDrawUsage)
  p.setUsage(T.DynamicDrawUsage)
  wall.geometry.boundingSphere.radius += 48
  const base = p.array.slice(),
    tile = uv.array.slice()
  site.add(wall, course.length * 0.5, Infinity)
  site.motion.push((time, progress, s, night) => {
    const station = Number.isFinite(s)
      ? s
      : Math.min(course.length + 75, -120 + time * 20)
    const gap = progress - station
    const fade = clamp((250 - gap) / 115)
    if (fade < 0.001) {
      wall.visible = false
      return
    }
    wall.visible = true
    const loc = course.point(station)
    const eye = course.point(progress)
    // Side sheets can bow around a bend, while the foot remains tied to
    // the actual pursuer's course station. Drift varies through the column.
    const axis = course.start?.yaw || 0,
      c = Math.cos(axis),
      sn = Math.sin(axis)
    const lateral = 0.74 * ((eye.x - loc.x) * c - (eye.z - loc.z) * sn)
    wall.rotation.y = axis + 0.041 * Math.sin(time * 0.18)
    wall.position.set(
      loc.x + c * lateral,
      g.groundAt(loc.x, loc.z),
      loc.z - sn * lateral,
    )
    cloth.color.setRGB(
      1.17 - night * 1.09,
      0.94 - night * 0.856,
      0.74 - night * 0.641,
    )
    cloth.opacity = (0.5 + 0.44 * clamp((130 - gap) / 120)) * fade
    for (let layer = 0; layer < 2; layer++)
      for (let i = 0; i <= n; i++) {
        const a = (2 * i) / n - 1
        const seed = time * 0.36 + a * 19.4 + layer
        const lift =
          (layer ? 4.5 : 10) * Math.sin(seed) +
          4 * Math.cos(30 * a - seed * 0.6)
        const gust = 3.7 * Math.sin(seed * 1.73) + 1.9 * Math.cos(seed * 2.34)
        for (let j = 0; j <= rows; j++) {
          const k = (layer * (n + 1) + i) * (rows + 1) + j
          const v = j / rows
          const y = base[3 * k + 1] + v * lift
          const z = base[3 * k + 2] + gust * (1 - v * 0.78)
          p.setY(k, y)
          p.setZ(k, z)
          uv.setX(
            k,
            tile[k * 2] * (layer ? -1.37 : 1) +
              time * (layer ? -0.009 : 0.003) +
              v * gust * 0.0021,
          )
          uv.setY(k, v + 0.014 * Math.sin(seed - v * 4.2))
        }
      }
    uv.needsUpdate = true
    p.needsUpdate = true
  })
}
