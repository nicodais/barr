// All 24 gates use the same two materials. Split the static geometry
// into sectors so gates behind the camera don't submit draw calls.
import * as T from 'three/webgpu'
import { kit, label } from './parts.js'
import { gates, spacing, wadi } from './wadi.js'

const ink = 0x26262a,
  vermilion = 0xff5711,
  reflector = 0xffe5ae
function markings() {
  const map = label(1024, 1024, (ctx) => {
    ctx.fillStyle = '#201e20'
    ctx.fillRect(0, 0, 1024, 1024)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const stripes = (x, y, n, h) => {
      ctx.fillStyle = '#ff5a11'
      for (let k = 0; k < n; k++) {
        ctx.beginPath()
        ctx.moveTo(x, y + h)
        ctx.lineTo(x + h * 0.46, y)
        ctx.lineTo(x + h * 0.91, y)
        ctx.lineTo(x + h * 0.45, y + h)
        ctx.fill()
        x += h * 0.66
      }
    }
    for (let i = 0; i < gates.length; i++) {
      const x = (i % 8) * 128,
        y = Math.floor(i / 8) * 128
      ctx.fillStyle = '#ff6718'
      ctx.fillRect(x + 3, y + 3, 122, 122)
      ctx.fillStyle = '#1e1a19'
      ctx.fillRect(x + 8, y + 9, 112, 110)
      stripes(x + 38, y + 16, 3, 19)
      ctx.font = 'italic 900 83px "Barlow Condensed", Impact, sans-serif'
      ctx.fillStyle = '#fff2d3'
      ctx.fillText(String(i + 1).padStart(2, '0'), x + 63, y + 83, 101)
    }
    ctx.fillStyle = '#f95b16'
    ctx.fillRect(0, 384, 1024, 8)
    ctx.fillRect(0, 504, 1024, 8)
    stripes(37, 414, 3, 68)
    stripes(825, 414, 3, 68)
    ctx.font = 'italic 900 92px "Barlow Condensed", Impact, sans-serif'
    ctx.fillStyle = '#fff1d6'
    ctx.fillText('WADI SABR', 512, 458, 610)
    for (let i = 0; i < 3; i++) {
      ctx.save()
      ctx.translate(45 + 150 * i, 518)
      ctx.fillStyle = '#ffaf33'
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.lineTo(81, 0)
      ctx.lineTo(124, 58)
      ctx.lineTo(81, 116)
      ctx.lineTo(0, 116)
      ctx.lineTo(43, 58)
      ctx.fill()
      ctx.restore()
    }
    ctx.fillStyle = '#ff5e14'
    ctx.fillRect(0, 650, 132, 374)
    ctx.fillStyle = '#ffe6c4'
    ctx.fillRect(0, 670, 132, 15)
    ctx.fillStyle = '#221e1b'
    ctx.fillRect(0, 876, 132, 136)
    ctx.translate(67, 781)
    ctx.rotate(-Math.PI / 2)
    ctx.font = 'italic 900 50px "Barlow Condensed", Impact, sans-serif'
    ctx.fillText('KARAK', 0, 4, 171)
    ctx.rotate(Math.PI / 2)
    stripes(-45, 928, 3, 37)
  })
  return new T.MeshStandardMaterial({
    map,
    roughness: 0.83,
    side: T.DoubleSide,
    emissiveMap: map,
    emissive: 0xffffff,
    emissiveIntensity: 0.32,
  })
}
export function wadiScene(g) {
  const group = new T.Group()
  group.name = 'Wadi Sabr'
  const paint = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.81,
  })
  const signs = markings()
  let K = kit()
  gates.forEach(({ a, s, width }, i) => {
    const cos = Math.cos(a),
      sin = Math.sin(a)
    const origin = wadi.point(s)
    const at = (x, y, z = 0) => [
      origin.x + x * cos - z * sin,
      y,
      origin.z + x * sin + z * cos,
    ]
    const ground = (d) => g.groundAt(origin.x + d * cos, origin.z + d * sin)
    const box = (c, x, y, z, w, h, b) =>
      K.box(paint, c, at(x, y, z), [w, h, b], 0, [0, -a, 0])
    // The driver approaches along +Z. Art faces back towards the car.
    function panel(x, y, z, w, h, u, v, sw, sh, flip = false, cloth = false) {
      const geo = new T.PlaneGeometry(w, h, cloth ? 8 : 1, 1)
      const { position, uv } = geo.attributes
      for (let j = 0; j < uv.count; j++) {
        const t = uv.getX(j)
        if (cloth)
          position.setZ(j, 0.075 * Math.sin(t * 8.2) * Math.sin(Math.PI * t))
        uv.setXY(
          j,
          (u + 2 + (flip ? 1 - t : t) * (sw - 4)) / 1024,
          1 - (v + 2 + (1 - uv.getY(j)) * (sh - 4)) / 1024,
        )
      }
      if (cloth) geo.computeVertexNormals()
      K.add(signs, 0xffffff, geo, at(x, y, z), [0, Math.PI - a, 0])
    }
    const arch = i % 6 === 0
    const top = Math.max(ground(width), ground(-width), ground(0)) + 6.32
    for (const sign of [-1, 1]) {
      // Jersey blocks abut the precise collision plane. Short sections
      // step down the camber independently instead of floating over it.
      for (let j = 0; j < 4; j++) {
        const x = sign * (width + 0.82 + 1.64 * j),
          y = ground(x)
        box(j % 2 ? 0xe8c499 : vermilion, x, y + 0.29, 0, 1.63, 1.26, 0.52)
        box(ink, x, y + 0.09, 0, 1.63, 0.43, 0.78)
        box(ink, x, y + 0.63, -0.275, 1.61, 0.44, 0.06)
        panel(x, y + 0.63, -0.313, 1.59, 0.41, 0, 512, 512, 128, sign < 0)
        box(reflector, x, y + 0.86, 0, 1.51, 0.06, 0.54)
      }
      const x = sign * (width + 0.15),
        y = ground(x)
      const height = arch ? top - y : 4.8
      box(ink, x, y + height * 0.5, 0, 0.2, height, 0.21)
      box(vermilion, x, y + height * 0.5, -0.11, 0.15, height, 0.045)
      box(reflector, x, y + height - 0.06, 0, 0.22, 0.12, 0.26)
      box(ink, x + sign * 0.49, y + 1.66, -0.12, 1.28, 1.28, 0.14)
      panel(
        x + sign * 0.49,
        y + 1.66,
        -0.2,
        1.26,
        1.26,
        128 * (i % 8),
        128 * Math.floor(i / 8),
        128,
        128,
      )
      const blade = x + sign * 0.43
      box(ink, blade, y + 4.66, 0, 0.99, 0.045, 0.055)
      panel(blade, y + 3.53, -0.035, 0.84, 2.29, 0, 650, 132, 374, false, true)
      // Perimeter delineators show the bends even behind a blind crest.
      for (let j = 1; j < 6; j++) {
        const p = wadi.point(s - (j * spacing) / 6, sign * 9.5),
          b = g.groundAt(p.x, p.z)
        for (const [c, dy, h] of [
          [ink, 0.37, 1.16],
          [vermilion, 0.99, 0.29],
          [reflector, 1.19, 0.12],
        ]) {
          K.box(paint, c, [p.x, b + dy, p.z], [0.14, h, 0.14], 0, [0, -a, 0])
        }
      }
    }
    if (arch) {
      box(ink, 0, top, 0, 2 * width + 0.51, 0.17, 0.24)
      box(ink, 0, top - 1.23, 0, 2 * width + 0.51, 0.1, 0.19)
      panel(
        0,
        top - 0.625,
        -0.09,
        width * 2.11,
        1.19,
        0,
        384,
        1024,
        128,
        false,
        true,
      )
    }
    if (i % 4 === 3) K.finish(group, 'Wadi gate')
  })
  g.rig.scene.add(group)
}
