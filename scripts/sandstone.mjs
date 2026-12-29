// Bake a periodic, six-metre exposure of sorted sand, iron-cemented beds and
// intersecting erosion channels. All three maps come from one relief field.
// Optional rebuild with Node and ffmpeg. The browser loads the finished JPEGs.
import { mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
const N = 1024,
  M = N * N
const out = 'assets/strata/'
mkdirSync(out, { recursive: true })
const random = (x, y, s) => {
  let h = Math.imul(x, 1542367) ^ Math.imul(y, 342517) ^ Math.imul(s, 31553)
  h = Math.imul(h ^ (h >>> 16), 0x21f0aaad)
  h = Math.imul(h ^ (h >>> 15), 0x735a2d97)
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296
}
const unit = (t) => Math.max(0, Math.min(1, t))
const lerp = (a, b, t) => a + (b - a) * t
const smooth = (t) => t * t * (3 - 2 * t)
const wrap = (a, n) => a - n * Math.floor(a / n)
const ease = (a, b, v) => smooth(unit((v - a) / (b - a)))
function field(u, v, w, h, s) {
  const x = u * w,
    z = v * h,
    i = Math.floor(x),
    j = Math.floor(z)
  const a = smooth(x - i),
    b = smooth(z - j)
  const x0 = wrap(i, w),
    x1 = (x0 + 1) % w,
    y0 = wrap(j, h),
    y1 = (y0 + 1) % h
  return (
    lerp(
      lerp(random(x0, y0, s), random(x1, y0, s), a),
      lerp(random(x0, y1, s), random(x1, y1, s), a),
      b,
    ) *
      2 -
    1
  )
}
const bump = new Float32Array(M),
  tint = new Float32Array(M),
  dust = new Float32Array(M)
const stone = new Uint8ClampedArray(3 * M),
  normal = new Uint8ClampedArray(3 * M),
  rough = new Uint8ClampedArray(M)
const tau = 2 * Math.PI
for (let j = 0, k = 0; j < N; j++)
  for (let i = 0; i < N; i++, k++) {
    const u = i / N,
      v = j / N
    const grain = field(u, v, 612, 702, 171) + 0.51 * (random(i, j, 115) - 0.5)
    const pores = field(u, v, 363, 291, 178)
    const warp =
      field(u, v, 4, 3, 10) * 0.032 +
      field(u, v, 14, 8, 127) * 0.0042 +
      0.0014 * field(u, v, 51, 25, 171)
    const a =
      u +
      field(u, v, 4, 2, 97) * 0.039 +
      field(u, v, 13, 15, 53) * 0.006 +
      field(u, v, 46, 52, 227) * 0.0017
    const fault = field(a, v, 7, 2, 47)
    const bend = field(a, v, 22, 6, 174)
    const line =
      fault + 0.27 * bend + 0.12 * field(a, v, 29, 16, 962) + 0.018 * pores
    const ridge =
      (1 - ease(0.006, 0.118, Math.abs(line))) *
      (0.52 + 0.49 * field(u, v, 5, 5, 114))
    const crack =
      (1 - ease(0.0, 0.033, Math.abs(line))) *
      ease(-0.52, 0.51, field(u, v, 3, 7, 303))
    const z =
      v +
      warp +
      0.011 * ease(-0.03, 0.041, line) +
      0.012 * Math.sin(tau * (u + warp * 0.4))
    // Bands thin and merge along the outcrop. Bedding planes are exposed
    // on the edge of each harder layer but submerged beneath the softer one.
    const sort = field(a, z, 2, 12, 56)
    const size = field(a, z, 7, 24, 403)
    const hardness = field(a, z, 3, 14, 141) + 0.48 * size
    const layer =
      z * 13 +
      0.37 * field(a, z, 4, 5, 88) +
      0.13 * field(a, z, 12, 10, 83) +
      0.023 * pores
    const f = layer - Math.floor(layer)
    const bed = 1 - ease(0, 0.127, Math.min(f, 1 - f))
    const shale = ease(-0.63, 0.49, hardness)
    const seam =
      bed * (0.26 + 0.82 * shale) * (0.6 + 0.42 * field(a, z, 12, 23, 104))
    const lenses =
      field(a, z, 9, 36, 141) * 0.6 +
      field(a, z, 22, 76, 190) * 0.29 +
      field(a, z, 80, 157, 283) * 0.14
    const vein = field(a, z, 8, 93, 107) * 0.61 + field(a, z, 34, 209, 59) * 0.3
    const pit = 1 - ease(-0.95, -0.38, pores + 0.16 * size + 0.09 * grain)
    const cross = field(a, z + 0.019 * field(a, z, 9, 3, 69), 6, 162, 437)
    const strata =
      (0.52 + 0.48 * shale) * (vein * 1.87 + cross * 0.73 + lenses * 2.15)
    const escarp = 0.32 * Math.cos(tau * f) + 0.17 * Math.sin(2 * tau * f)
    bump[k] =
      7.8 * sort +
      9.5 * hardness +
      7.7 * escarp * (0.4 + 0.6 * shale) +
      4.1 * field(a, z, 21, 17, 271) +
      strata +
      grain * 0.43 +
      0.31 * pores -
      1.26 * pit -
      4.3 * seam -
      5.4 * ridge -
      4.6 * crack
    tint[k] =
      0.32 * sort +
      0.63 * hardness +
      0.47 * size +
      0.34 * grain +
      0.19 * vein -
      0.39 * pit
    dust[k] = grade(
      field(a, z, 6, 6, 196) + 0.49 * field(a, z, 9, 14, 67) - 0.14 * sort,
    )
  }
function grade(x) {
  return ease(-0.75, 0.76, x)
}
const height = (i, j) => bump[(j & 1023) * N + (i & 1023)]
function hollow(i, j, d, y) {
  return Math.max(
    0,
    (height(i - d, j) +
      height(i + d, j) +
      height(i, j - d) +
      height(i, j + d)) *
      0.25 -
      y,
  )
}
for (let j = 0, k = 0; j < N; j++)
  for (let i = 0; i < N; i++, k++) {
    const y = bump[k]
    const x = (height(i - 1, j) - height(i + 1, j)) * 0.44
    const z = (height(i, j + 1) - height(i, j - 1)) * 0.44
    const l = 1 / Math.sqrt(1 + x * x + z * z)
    const pits =
      hollow(i, j, 2, y) * 0.13 +
      hollow(i, j, 5, y) * 0.088 +
      hollow(i, j, 16, y) * 0.046 +
      hollow(i, j, 39, y) * 0.017
    const gain =
      1 + 0.18 * tint[k] + 0.006 * y + 0.039 * (random(i, j, 521) - 0.5)
    const ao = 1 - 0.52 * (1 - Math.exp(-1.58 * pits))
    const light = gain * ao,
      iron = dust[k]
    normal[3 * k] = 127.5 * (1 + x * l)
    normal[3 * k + 1] = 127.5 * (1 + z * l)
    normal[3 * k + 2] = 127.5 * (1 + l)
    stone[3 * k] = light * (91 + 5 * iron)
    stone[3 * k + 1] = light * (89 - 6 * iron)
    stone[3 * k + 2] = light * (86 - 16 * iron)
    rough[k] =
      212 +
      17 * (1 - ao) -
      11 * tint[k] +
      14 * iron +
      10 * (random(i, j, 87) - 0.5)
  }
for (const [key, raw, q] of [
  ['color', stone, 2],
  ['normal', normal, 2],
  ['roughness', rough, 4],
]) {
  console.log(
    key,
    Array.from({ length: raw.length / M }, (_, i) => {
      let mean = 0,
        varn = 0
      for (let j = i; j < raw.length; j += raw.length / M) {
        mean += raw[j]
        varn += raw[j] ** 2
      }
      mean /= M
      return [Math.round(mean), Math.round(Math.sqrt(varn / M - mean ** 2))]
    }),
  )
  const tmp = out + 'field-' + process.pid + '.raw'
  writeFileSync(tmp, raw)
  try {
    execFileSync('ffmpeg', [
      '-v',
      'error',
      '-y',
      '-f',
      'rawvideo',
      '-pix_fmt',
      raw.length === M ? 'gray' : 'rgb24',
      '-s',
      N + 'x' + N,
      '-i',
      tmp,
      '-q:v',
      String(q),
      '-threads',
      '1',
      '-pix_fmt',
      'yuvj444p',
      '-frames:v',
      '1',
      out + 'rock_wall_08-' + key + '.jpg',
    ])
  } finally {
    rmSync(tmp)
  }
}
