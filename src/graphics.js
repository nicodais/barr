import * as T from 'three/webgpu'
import { limited, mobile } from './performance.js'
import { label } from './parts.js'
import { garage, liveries } from './club.js'
const black = '#111720',
  white = '#fff7e4'
function text(c, x, y, size, s, ink = white, stretch = 1) {
  c.save()
  c.translate(x, y)
  c.scale(stretch, 1)
  c.transform(1, 0, -0.15, 1, 0, 0)
  c.fillStyle = ink
  c.font = '1000 ' + size + 'px "Arial Black",Arial,sans-serif'
  c.textAlign = 'center'
  c.lineWidth = size * 0.034
  c.strokeStyle = ink
  c.strokeText(s, 0, 0)
  c.fillText(s, 0, 0)
  c.restore()
}
// The atlas is drawn in millimetres. Both sides read from left to right.
export function wrap(body, number) {
  const [, red, honey] = liveries[garage(body).skin]
  const pickup = body === 'pickup'
  // Rasterize at the working resolution instead of allocating the 4K
  // canvas first. The artwork is still laid out in the original units.
  const width = limited ? 1024 : mobile ? 1536 : 2048
  return label(width, width / 4, (c, w, h) => {
    c.scale(w / 5200, h / 1024)
    c.translate(2600, 464)
    const poly = (ink, ...pts) => {
      c.beginPath()
      for (let [z, y] of pts) c.lineTo(-z, -y)
      c.closePath()
      c.fillStyle = ink
      c.fill()
    }
    poly(
      black,
      [2500, -126],
      [1030, -264],
      [270, -227],
      [-1340, 346],
      [-1800, 346],
      [-330, 17],
      [66, -194],
      [2500, -110],
    )
    poly(
      black,
      [2490, -290],
      [630, -327],
      [-240, -216],
      [-1560, 305],
      [-2470, 357],
      [-2500, -610],
      [2500, -610],
    )
    poly(
      red,
      [2280, -222],
      [242, -314],
      [-1205, 240],
      [-1790, 380],
      [-891, 67],
      [175, -375],
      [2300, -261],
    )
    poly(
      honey,
      [1360, -321],
      [252, -381],
      [-1100, 118],
      [210, -432],
      [1480, -368],
    )
    poly('#8b2117', [-100, -309], [-1370, 133], [-1800, 153], [-477, -317])
    for (let i = 0; i < 15; i++) {
      let z = -1090 - i * 74
      poly(black, [z, 244], [z - 27, 244], [z + 101, 141], [z + 136, 141])
    }
    const x = pickup ? -721 : -505
    c.fillStyle = black
    c.fillRect(x - 221, -182, 442, 450)
    c.fillStyle = white
    c.fillRect(x - 209, -170, 418, 426)
    c.fillStyle = red
    c.fillRect(x - 209, -170, 418, 74)
    text(c, x, -114, 49, 'S H A M A L', white, 1.09)
    text(c, x, 171, 320, number, black, 0.92)
    text(c, x, 230, 35, 'DESERT  RACING', black, 1.13)
    text(c, 413, -36, 106, 'SHAMAL', black, 1.36)
    text(c, 361, 11, 33, 'R A L L Y    /    U A E', black, 1.25)
    text(c, -14, 461, 44, '4 W D     /     R A L L Y   S P O R T', white, 1.36)
  })
}
export function graphic(type, number) {
  const red = liveries[garage(number === '54' ? 'pickup' : 'wagon').skin][1]
  const glass = type === 'windscreen' || type === 'rear'
  const width = glass ? (mobile || limited ? 512 : 768) : 256
  const map = label(width, width / 2, (c) => {
    const w = 1024,
      h = 512
    c.scale(width / w, width / w)
    if (type === 'windscreen') {
      c.fillStyle = black
      c.fillRect(0, 0, w, 104)
      c.fillStyle = red
      c.fillRect(0, 103, w, 6)
      for (let i = 0; i < 3; i++) {
        c.save()
        c.translate(270 + i * 39, 23)
        c.transform(1, 0, -0.42, 1, 0, 0)
        c.fillRect(0, 0, 27, 60)
        c.restore()
      }
      text(c, 574, 82, 84, 'SHAMAL', white, 1.1)
    } else if (type === 'rear') {
      for (let i = 0; i < 11; i++) {
        c.fillStyle = 'rgba(191,107,58,.46)'
        c.fillRect(22, 50 + i * 37, w - 44, 1.8)
      }
      c.save()
      c.translate(8, 27)
      if (number === '27') c.scale(0.79, 0.79)
      text(c, 117, 171, 196, number, white, 0.93)
      c.fillStyle = red
      c.fillRect(18, 183, 202, 38)
      text(c, 118, 212, 27, 'DESERT TOUR', white, 1.08)
      c.restore()
      if (number === '27') return
      text(c, 799, 451, 37, 'SHAMAL  /  RACING', white, 1.07)
      c.fillStyle = red
      c.fillRect(616, 467, 362, 6)
    } else if (type === 'tail') {
      c.fillStyle = black
      c.fillRect(0, 0, w, h)
      text(c, 503, 335, 266, 'SHAMAL', white, 0.78)
    } else if (type === 'mud') {
      c.fillStyle = '#ad2411'
      c.fillRect(0, 0, w, h)
      text(c, 503, 349, 217, 'SHAMAL', white, 0.95)
    } else {
      c.fillStyle = black
      c.fillRect(0, 0, w, h)
      c.fillStyle = red
      c.fillRect(0, 0, 188, h)
      text(c, 581, 447, 530, number, white, 1.19)
    }
  })
  return new T.MeshStandardMaterial({
    map,
    alphaTest: 0.17,
    roughness: 0.58,
    metalness: 0.09,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  })
}
export function applyGraphics(view, mat, body, id) {
  const skin = wrap(body, id)
  mat.shamalFilm = skin
  const old = mat.onBeforeCompile,
    cache = mat.customProgramCacheKey()
  mat.onBeforeCompile = (shader, ...args) => {
    old.call(mat, shader, ...args)
    shader.uniforms.filmMap = { value: skin }
    shader.fragmentShader =
      'uniform sampler2D filmMap;\n' +
      shader.fragmentShader.replace(
        '#include <alphamap_fragment>',
        `
   vec2 st=vec2(.5-sign(vBodyPosition.x)*vBodyPosition.z/5.2,.547+vBodyPosition.y/1.024);
   vec4 inkRally=texture2D(filmMap,clamp(st,.001,.999));
   float panels=smoothstep(.73,.91,abs(normalize(vBodyNormal).x))*smoothstep(.72,.85,abs(vBodyPosition.x))*(1.-smoothstep(.254,.28,vBodyPosition.y));
   diffuseColor.rgb=mix(diffuseColor.rgb,inkRally.rgb,inkRally.a*panels);
   #include <alphamap_fragment>`,
      )
  }
  mat.customProgramCacheKey = () => cache + '-works'
  mat.addEventListener('dispose', () => skin.dispose())
}
