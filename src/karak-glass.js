// A fluted Karak glass in a 96 × 104 design space. Static glass and
// reflections are cached separately so that the tea can move between them.
// The dash and the high-resolution score card share the same drawing.
const tau = Math.PI * 2
const clamp = (x, low, high) => Math.min(high, Math.max(low, x))
const layers = new WeakMap()
const angles = Array.from({ length: 48 }, (_, i) => [
  Math.cos((i * tau) / 48),
  Math.sin((i * tau) / 48),
])
let inner
function gradient(c, x, y, x2, y2, palette) {
  const g = c.createLinearGradient(x, y, x2, y2)
  for (let i = 0; i < palette.length; i += 2)
    g.addColorStop(palette[i], palette[i + 1])
  return g
}
function oval(c, x, y, w, h, color, rotation = 0, edge = null, width = 1) {
  c.beginPath()
  c.ellipse(x, y, w, h, rotation, 0, tau)
  if (color) {
    c.fillStyle = color
    c.fill()
  }
  if (edge) {
    c.strokeStyle = edge
    c.lineWidth = width
    c.stroke()
  }
}
function paint(c, path, color) {
  c.fillStyle = color
  c.fill(new Path2D(path))
}
function line(c, path, width, color) {
  c.lineWidth = width
  c.strokeStyle = color
  c.stroke(new Path2D(path))
}
function back(c) {
  paint(
    c,
    'M16 22C17 36 24 48 22 70L20 87Q18 98 48 98Q78 98 76 87L74 70C72 48 79 36 80 22Z',
    gradient(c, 16, 0, 80, 0, [
      0,
      '#ffffffd4',
      0.065,
      '#ecf5ff5e',
      0.16,
      '#37221052',
      0.29,
      '#ffdd9b3d',
      0.47,
      '#67422437',
      0.65,
      '#2f212455',
      0.84,
      '#f5f4ef4d',
      0.95,
      '#cdd4df99',
      1,
      '#ebf8ffdf',
    ]),
  )
  oval(c, 48, 22, 31.7, 7.65, '#30232872', 0, '#ffeecef0', 1.55)
  oval(c, 48, 22, 29.3, 6.3, '#1c13184f', 0, '#a0a5a690', 0.9)
  oval(c, 48, 88, 26.5, 7.7, '#fce0ac73', 0, '#fff2d196', 1.15)
  oval(c, 48, 89, 24.6, 5.8, '#251511a0', 0, '#fffff28a', 1.3)
  oval(c, 48, 85, 23.8, 5.5, '#55240d59')
}
function front(c) {
  const shell =
    'M16 22C17 36 24 48 22 70L20 87Q18 98 48 98Q78 98 76 87L74 70C72 48 79 36 80 22'
  line(
    c,
    shell,
    1.2,
    gradient(c, 0, 25, 0, 98, [
      0,
      '#fff9edec',
      0.35,
      '#f4f2e196',
      0.62,
      '#fff1da79',
      1,
      '#c1d7f9f9',
    ]),
  )
  c.clip(new Path2D(shell))
  c.lineCap = 'round'
  // The secondary reflections shift outwards at the thick base.
  const gleam = gradient(c, 0, 35, 0, 92, [
    0,
    '#ffffff00',
    0.16,
    '#fffced8f',
    0.49,
    '#f9f4e333',
    0.81,
    '#fff9f296',
    0.97,
    '#fff4d900',
  ])
  const shade = gradient(c, 0, 34, 0, 92, [
    0,
    '#14060000',
    0.28,
    '#51220457',
    0.55,
    '#3a190a37',
    0.77,
    '#10080b73',
    1,
    '#5a300700',
  ])
  for (const u of [-0.94, -0.78, -0.5, -0.18, 0.16, 0.5, 0.78, 0.94]) {
    const w = 2.4 - 1.32 * u * u
    const xy = (x, y) => 48 + u * x + ' ' + (y - 4 * u * u)
    const path =
      'M' + xy(27, 38) + ' C' + xy(22, 57) + ' ' + xy(23, 63) + ' ' + xy(26, 89)
    line(c, path, w * 1.67, shade)
    c.translate(w * 0.73, 0)
    line(c, path, w * 0.58, gleam)
    c.translate(-w * 0.73, 0)
  }
  const reflection = gradient(c, 0, 23, 0, 92, [
    0,
    '#ffffede0',
    0.27,
    '#fff2db69',
    0.61,
    '#ffe8b614',
    1,
    '#fdf3e56e',
  ])
  paint(
    c,
    'M20 27Q26 52 26 69C25 82 22 86 25 88Q26 85 28 71C29 59 30 43 26 28Z',
    reflection,
  )
  paint(
    c,
    'M63 30C62 46 64 62 66 74L68 83C65 60 68 43 73 27Z',
    gradient(c, 0, 27, 0, 75, [
      0,
      '#ffeadc68',
      0.3,
      '#fffbda15',
      0.72,
      '#ffefbc0c',
      1,
      '#fffacd48',
    ]),
  )
  line(c, 'M18.4 25Q19.1 33 23.4 47', 1.7, '#fffdf4eb')
  line(c, 'M25 30Q28 42 28 46', 0.8, '#fff2ddeb')
  line(c, 'M76 27Q73 39 72 44', 2.6, '#fff6e897')
  line(c, 'M22.9 77L22 86M72 72L73.4 84', 1.7, '#fff8e0c1')
  line(c, 'M20 87C19 98 77 98 76 87', 2.3, '#241d1ca0')
  line(c, 'M20 88C19 100 77 100 76 88', 1.25, '#fefcddc9')
  line(
    c,
    'M21 87Q21 90 28 91.4M72 89Q69 92 61 92.4M31 95.8L37 96.4',
    1.4,
    '#fff9ebe6',
  )
  line(c, 'M16 22C17 32.5 79 32.5 80 22', 1.8, '#58280c95')
  line(c, 'M16 22C17 32 79 32 80 22', 1.1, '#fff4d0d9')
  line(c, 'M17 22Q18 26 29 27.4M66 27Q73.5 26 76 24', 1.6, '#fffdeed4')
}
function shell(c) {
  let cached = layers.get(c.canvas)
  const width = c.canvas.width,
    height = c.canvas.height
  if (cached?.back.width === width && cached.back.height === height)
    return cached
  inner ??= new Path2D(
    'M19 22C20 34 27 53 25 69L24 83C24 92 72 92 72 83L71 69C69 53 76 34 77 22C76 14 20 14 19 22Z',
  )
  function draw(layer) {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    ctx.scale(width / 96, height / 104)
    layer(ctx)
    return canvas
  }
  cached = { back: draw(back), front: draw(front) }
  layers.set(c.canvas, cached)
  return cached
}

// Radius at each height. Integrate horizontal disks once to convert a volume
// fraction to a fill height through the narrow waist of the glass.
function radius(y) {
  const dy = y - 64
  return 22.72 + dy * dy * 0.00365
}
const level = new Float32Array(57)
for (let i = 1; i < level.length; i++)
  level[i] = level[i - 1] + radius(83.5 - i) ** 2
function depth(tea) {
  let i = 1
  const volume = tea * level[56]
  while (i < 56 && level[i] < volume) i++
  return 84 - i - (volume - level[i - 1]) / (level[i] - level[i - 1])
}
function teaSurface(c, run, tilt, t, splash, reduced) {
  const tea = clamp(run.tea, 0, 1)
  const y = depth(tea)
  const amplitude = Math.min(1, tea * 6)
  const wave = reduced ? 0 : run.wave || 0
  const surge = reduced ? 0 : clamp(run.surge || 0, -1, 1)
  const crest = reduced ? 0 : run.crest || 0
  const slant = amplitude * (tilt * 19 + wave * 3.5 * Math.cos(17 * t))
  const pulse = amplitude * (crest * 12 + wave * 4 * Math.sin(16 * t))
  const ripple =
    amplitude * (0.17 + wave * 1.5 + splash * 1.2 + Math.abs(slant) * 0.04)
  const phase = t * 5
  // x and z are normalized horizontal coordinates in the cup. Project
  // front and rear depths separately, preserving the level at the edges.
  function height(x, z) {
    return clamp(
      y +
        slant * x +
        surge * z * 4.6 * amplitude +
        pulse * (0.25 - x * x) +
        ripple * Math.sin(phase + 5 * x + 2 * z),
      22,
      83,
    )
  }
  function ellipse(r, irregular = 0, body = false) {
    c.beginPath()
    for (let i = 0; i < (body ? 25 : 48); i++) {
      const v = angles[i]
      const size =
        r +
        irregular *
          (Math.sin(i * 4.13 + phase * 0.3) + 0.7 * Math.sin(i * 1.75))
      const x = v[0] * size,
        z = v[1] * size
      const h = height(x, z),
        w = radius(h)
      if (body && i === 0) c.moveTo(88, h)
      c.lineTo(48 + x * w, h + z * w * 0.216)
      if (body && i === 24) c.lineTo(8, h)
    }
    if (body) {
      c.lineTo(8, 92)
      c.lineTo(88, 92)
    }
    c.closePath()
  }
  c.save()
  c.clip(inner)
  // Keep both absorption gradients inside the liquid contour, even on
  // steep leans. A straight horizontal tint creates a false second level.
  c.save()
  ellipse(1, 0, true)
  c.clip()
  c.fillStyle = gradient(c, 0, y - 8, 0, 91, [
    0,
    '#eda55d',
    0.2,
    '#df8c43',
    0.48,
    '#ca6f30',
    0.82,
    '#ab4e19',
    1,
    '#652305',
  ])
  c.fillRect(16, 15, 64, 78)
  c.fillStyle = gradient(c, 19, 0, 77, 0, [
    0,
    '#410e02ac',
    0.16,
    '#7b36003b',
    0.28,
    '#ffae382d',
    0.46,
    '#fff1af26',
    0.7,
    '#61240533',
    0.88,
    '#4418014d',
    1,
    '#611604b3',
  ])
  c.fillRect(16, 15, 64, 78)
  c.restore()
  ellipse(1.02)
  c.fillStyle = gradient(c, 21, 0, 76, 0, [
    0,
    '#e39b53',
    0.23,
    '#fff2bf',
    0.59,
    '#ffde97',
    1,
    '#e4a55e',
  ])
  c.fill()
  ellipse(0.899, 0.028)
  c.fillStyle = gradient(c, 21, 0, 76, 0, [
    0,
    '#ffcf88',
    0.22,
    '#f3b165',
    0.55,
    '#cf752d',
    0.9,
    '#f4ae58',
    1,
    '#f6be7d',
  ])
  c.fill()
  // Bubbles follow the local surface and gather on the raised side.
  for (let i = 0; i < 34; i++) {
    const a = i * 2.39996 + 0.12 * Math.sin(0.9 * t + i * 0.32) - surge * 0.11
    const r = 0.9 + 0.062 * Math.sin(i * 2 + t * 0.7) - (i % 7 === 0 ? 0.18 : 0)
    const x = r * Math.cos(a),
      z = r * Math.sin(a)
    const h = height(x, z),
      w = radius(h)
    const size =
      (0.42 + 0.61 * Math.sin(11 * i + t * 0.72) ** 2) * (1 - tilt * x * 0.48)
    oval(
      c,
      48 + x * w,
      h + z * w * 0.216,
      size,
      size * 0.65,
      i % 3 ? '#ffefc8' : '#b86528',
      Math.atan2(slant, 26),
      '#ffdfa9',
      0.32,
    )
  }
  c.restore()
}

// A single decaying burst. The splash value follows exp(-4t), so the spray
// remains attached to the spill event on every frame, including rewinds.
function spray(c, side, splash) {
  const age = -Math.log(splash) * 0.25
  c.save()
  c.translate(48, 22)
  c.scale(side, 1)
  const stream = clamp(1 - age * 2.9, 0, 1)
  if (stream > 0) {
    c.save()
    c.translate(26, 0)
    c.scale(1, stream)
    c.globalAlpha = Math.min(1, stream * 3)
    paint(
      c,
      'M-9 4Q2 -6 5 -9C10 -13 14 -10 15 -5Q11 -10 10 -5Q9 1 4 2T-9 4Z',
      gradient(c, 0, -11, 0, 4, [0, '#ffdf97', 0.52, '#f7a44c', 1, '#bd5e22']),
    )
    line(c, 'M-7 3C1 -2 8 -16 14 -7', 0.96, '#ffeab9')
    c.restore()
  }
  for (let i = 0; i < 11; i++) {
    const p = age - 0.014 * i
    if (p < 0 || p > 0.65) continue
    const x = 29 + Math.sin(i * 2.17) * 4 + (17 + 15 * Math.sin(i * 4.5)) * p
    const y = -2 - p * (46 + 30 * Math.cos(2.2 * i)) + 225 * p * p
    c.globalAlpha = clamp(Math.min((45 - x) * 0.32, (70 - y) * 0.08), 0, 1)
    const size = 1 + 0.58 * Math.sin(4 * i)
    oval(
      c,
      x,
      y,
      size,
      size * (1 + Math.abs(p - 0.15) * 3.8),
      '#e28a3c',
      0.47 - 1.76 * p,
      '#ffe4ad',
      0.64,
    )
  }
  // Some tea runs down the glass after the airborne droplets have fallen.
  const k = clamp(1 - age * 1.35, 0, 1)
  c.globalAlpha = Math.min(1, k * 2.4)
  const len = 6 + 36 * (1 - k)
  const x = 30 - 6 * Math.sin(len * 0.033)
  line(c, 'M30 1Q29 9 ' + x + ' ' + len, 1.6, '#c66d27')
  oval(c, x, len, 1.22, 1.9, '#d17d31', 0, '#ffe2a4', 0.5)
  c.restore()
}
export function glass(c, run, reduced = false) {
  const t = reduced ? 0 : run.time || 0
  const tilt = reduced ? 0 : clamp(run.tilt || 0, -1, 1)
  const splash = reduced ? 0 : run.splash || 0
  const layers = shell(c)
  c.save()
  c.clearRect(0, 0, c.canvas.width, c.canvas.height)
  c.scale(c.canvas.width / 96, c.canvas.height / 104)
  oval(c, 48, 96, 33, 6, '#0006')
  c.translate(48, 88)
  c.rotate(-tilt * 0.057)
  c.translate(-48, -88)
  c.drawImage(layers.back, 0, 0, 96, 104)
  if (run.tea > 0) teaSurface(c, run, tilt, t, splash, reduced)
  c.drawImage(layers.front, 0, 0, 96, 104)
  if (run.tea > 0 && !reduced) {
    for (let i = 0; i < 2; i++) {
      const x = 41 + 14 * i
      const phase = t * 2.4 + i
      const d = 4 * Math.sin(phase)
      const z = 4 * Math.cos(phase)
      c.beginPath()
      c.moveTo(x, 20)
      c.bezierCurveTo(x - d, 14, x + d, 10, x + z, 3)
      c.lineWidth = 1.3
      c.strokeStyle = gradient(c, 0, 3, 0, 20, [
        0,
        '#fffde800',
        0.65,
        '#fffde876',
        1,
        '#fffde82a',
      ])
      c.stroke()
    }
  }
  if (splash > 0.05) spray(c, run.splashSide || Math.sign(-tilt) || 1, splash)
  c.restore()
}
