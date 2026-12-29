// Wind-worn sandstone. The broad beds continue through a whole ridge.
// Harder beds project over softer ones. Split joints turn into talus, and
// the crest is sampled by the same skyline that shadows the sand.
import * as T from 'three/webgpu'
import { wallMap } from './performance.js'
import { summit } from './relief.js'
import { hash, Batch, tau, clamp } from './expedition-art-mesh.js'

function relief(s, side) {
  const a = s * 0.031 + side * 2.73
  const swell = Math.sin(s * 0.016 + side)
  const shelf = (1 - Math.abs(Math.sin(a))) ** 0.47
  const saddle = Math.abs(Math.cos(s * 0.052 + side * 0.35)) ** 9
  const ravine = Math.abs(Math.cos(s * 0.0104 + side * 1.65)) ** 40
  return (
    (31 + 12 * swell + 34 * shelf + 7 * Math.sin(s * 0.109) - 15 * saddle) *
    (1 - 0.75 * ravine)
  )
}

// Reuse the scanned sandstone colour and tangent-space normals. UVs are
// unwrapped along the route with constant world scale, even at the seams.
// The map cache belongs to the global field and survives mode switches.
function sandstone(site) {
  const rock = site.own(
    new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.91,
      metalness: 0,
      side: T.DoubleSide,
      normalScale: new T.Vector2(0.72, 0.72),
    }),
  )
  if (typeof window !== 'undefined' && window.shamalAsset) {
    const loader = new T.TextureLoader()
    site.load(
      Promise.all([wallMap(loader, 'color'), wallMap(loader, 'normal')]),
      ([map, normals]) => {
        map.wrapS = map.wrapT = normals.wrapS = normals.wrapT = T.RepeatWrapping
        map.colorSpace = T.SRGBColorSpace
        rock.color.setRGB(2.78, 2.88, 3.19)
        rock.map = map
        rock.normalMap = normals
        rock.needsUpdate = true
      },
    )
  }
  return rock
}

const tones = [0xc8895e, 0xcf926a, 0xb87f62, 0xcb9877, 0xdeae83, 0xb47552].map(
  (c) => new T.Color(c),
)
function ridge(site, surface, start, end, side, step) {
  const { course, floor } = site
  const beds = site.mobile ? 5 : 7
  const rows = 4 + 4 * beds
  for (let j = start; j <= end; j++) {
    const s = j * step
    const seed = 1071 + 7 * j + side * 399
    const h = Math.max(7, relief(s, side))
    const toe = course.width + 6.1 + 7.2 * Math.sin(0.027 * s + side * 2.9) ** 2
    const base = course.point(s, toe * side)
    const ground = floor(base.x, base.z)
    const cleft = clamp((hash(seed + 11) - 0.71) * 4)
    const split =
      2.4 * Math.sin(s * 0.19) + 1.34 * Math.sin(s * 0.383 + side) + cleft * 3.8
    const fault =
      1.19 * Math.sin(s * 0.24 + 0.87) + 0.54 * Math.cos(s * 0.56 * side)
    const width = clamp(14 + 0.21 * h + split, 8, 39)
    let travel = 0,
      prior = toe
    for (let k = 0; k < rows; k++) {
      const bed = Math.max(0, Math.floor((k - 1) / 4)),
        index = (k - 1) % 4
      const t = k === 0 ? 0 : clamp((bed + [0, 0.62, 0.79, 0.92][index]) / beds)
      const hard = hash(1779 + bed * 5 + side * 12)
      const joint = cleft * (0.82 + 0.18 * Math.sin(t * 11 + s * 0.3))
      const wrinkle = hash(seed * 391 + 47 * bed) - 0.5
      // The two base rows descend below the sand at the toe. Later beds
      // recess with height, interrupted by buttresses and capping slabs.
      const layer = k === 0 ? 0 : [0.24, 0.91, -0.68, -0.51][index]
      let offset =
        toe +
        width * (0.23 * t + 0.63 * Math.sqrt(t)) +
        Math.min(1, t * 7) *
          (split + 2.4 * wrinkle + 0.74 * Math.sin(s * 0.16 + t * 3.4)) +
        layer * (0.63 + hard) +
        Math.min(1, 7 * t) * fault
      if (k === rows - 2) offset += 12 + 3 * wrinkle
      if (k === rows - 1) offset += 17 + 5 * wrinkle
      offset = Math.max(course.width + 4.52, offset)
      const loc = course.point(s, side * offset)
      const dip = 1.08 * Math.sin(s * 0.057 + bed * 0.39) + 0.62 * fault
      const apron = k === 0 || k === rows - 1
      const y = apron
        ? floor(loc.x, loc.z) - 10
        : ground +
          h * t +
          dip +
          0.65 * wrinkle +
          0.33 * Math.cos(s * 0.39 + t * 4)
      const tone = tones[(bed + 2 + side) % tones.length]
      const age = (1 - 0.36 * joint) * (1 - 0.32 * (1 - t) ** 5)
      const grain = 0.97 + 0.07 * wrinkle + 0.033 * Math.sin(0.5 * s)
      const edge = apron ? 0.4 : [1.02, 0.79, 0.91, 1.14][index] || 1
      travel += Math.abs(offset - prior)
      prior = offset
      const n = surface.v(
        [loc.x, y, loc.z],
        tone,
        age * edge * grain,
        s / 8.9 + Math.sin(s * 0.06) * 0.09,
        (y + 0.33 * travel + 0.24 * fault) / 7.8,
      )
      if (j > start && k > 0) {
        if (side === 1) surface.join(n - rows - 1, n - 1, n, n - rows)
        else surface.join(n - rows - 1, n - rows, n, n - 1)
      }
    }
  }
}

// Clusters of fallen blocks interrupt the long columns. Burial keeps each
// one planted on a bank even when the crest twists above an abrupt dip.
function rubble(site, surface, s, side, seed) {
  const half = site.course.width
  const d = half + 7 + hash(seed) * 5
  const r = 1.55 + 1.25 * hash(seed + 9),
    h = 2.1 + 6 * hash(seed + 16)
  const tilt = 0.25 * hash(seed + 60) - 0.13
  const center = site.course.point(s, side * d)
  const ground = site.floor(center.x, center.z)
  const count = 7,
    start = surface.xyz.length / 3
  for (let j = 0; j < 4; j++) {
    for (let k = 0; k <= count; k++) {
      const t = k % count,
        a = (t * tau) / count + hash(seed + 39)
      const radius =
        (0.76 + 0.21 * hash(seed + 23 * t)) * [1, 0.96, 0.81, 0.65][j]
      const slip = r * radius * Math.cos(a),
        along = r * 1.4 * radius * Math.sin(a)
      const pos = site.course.point(s + along, side * (d + slip + 0.17 * j))
      const y =
        ground +
        h * [-1.4, 0.22, 0.86, 1][j] +
        tilt * along +
        0.39 * hash(seed + 12 * t)
      const n = surface.v(
        [pos.x, y, pos.z],
        tones[seed % tones.length],
        [0.4, 0.72, 0.86, 1.1][j] * (0.94 + 0.12 * hash(seed + t)),
        (k / count) * 1.3,
        y / 6,
      )
      if (j && k) {
        if (side > 0) surface.join(n - count - 2, n - 1, n, n - count - 1)
        else surface.join(n - count - 2, n - count - 1, n, n - 1)
      }
    }
  }
  const top = start + 3 * (count + 1)
  for (let j = 1; j < count - 1; j++) {
    if (side > 0) surface.ids.push(top, top + j + 1, top + j)
    else surface.ids.push(top, top + j, top + j + 1)
  }
}

export function sandstonePass(site) {
  const rock = sandstone(site)
  const end = site.course.length
  const segments = Math.max(5, Math.round(end / 164)),
    columns = site.mobile ? 38 : 62
  const step = end / (segments * columns)
  // A short wing extends beyond each end so no sheet terminates visibly
  // at the start line or just beyond the finish.
  for (let i = 0; i < segments; i++) {
    const a = i * columns - (i === 0 ? 10 : 0)
    const b = (i + 1) * columns + (i === segments - 1 ? 10 : 0)
    const surface = new Batch()
    for (const side of [-1, 1]) {
      ridge(site, surface, a, b, side, step)
      const count = site.mobile ? 6 : 11
      for (let j = 0; j < count; j++) {
        const seed = 937 + side * 111 + i * 38 + j
        const s = (a + ((b - a) * (j + 0.2 + hash(seed) * 0.64)) / count) * step
        rubble(site, surface, s, side, seed)
      }
    }
    const wall = surface.mesh(rock, 'Cliff beds ' + (i + 1))
    site.add(
      wall,
      (a + b) * step * 0.5,
      (b - a) * step * 0.5 + (site.mobile ? 373 : 586),
    )
    site.contacts?.wall(wall.geometry)
    site.peaks.push(summit(wall))
  }
}
