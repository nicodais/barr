// Wind markers at each area's high point. Only the leading vertices in
// the structures batch move. The poles and all footings stay on the same
// triangles as the wheels, even on the steep side of the summit.
import { DynamicDrawUsage, Vector3 } from 'three/webgpu'

const cols = 17,
  rows = 4,
  count = 3 * rows * cols
const cream = 0xfff1d4,
  red = 0xc04021,
  brass = 0xbe8a41,
  dark = 0x46362b

export function summit({ f, body, metal, cast }) {
  const supports = [0, 1, 3].map((i) => {
    const x = Math.cos(i * 1.7) * (3 + i * 2.2),
      z = Math.sin(i * 1.7) * (3 + i * 2.2)
    return { x, z, y: f.ground(x, z), main: !i, h: i ? 3.54 : 5.04 }
  })
  // One checked summit banner and two tapered course markers cut from
  // the existing fabric atlas. Keep the whole hoist inside the sleeve.
  for (const { x, y, z, h, main } of supports) {
    for (let row = 0; row < rows; row++) {
      const v = row / (rows - 1) - 0.5
      for (let j = 0; j < cols; j++) {
        const u = j / (cols - 1)
        const k = body.v(
          f(x + u * 2, y + h - 0.71 - v * 1.15, z),
          cream,
          1,
          main ? 0.505 + 0.49 * u : 0.25 - 0.45 * v,
          main ? 0.25 - 0.24 * v : 0.51 + 0.47 * u,
        )
        if (j && row) body.join(k - 1, k, k - cols, k - cols - 1)
      }
    }
  }
  for (const { x, y, z, h, main } of supports) {
    function ring(batch, from, to, r, tone, top = r, cap = false) {
      batch.rod(f(x, y + from, z), f(x, y + to, z), r, tone, 8, top, cap)
    }
    ring(body, -0.42, h, 0.067, dark, 0.039, true)
    ring(body, h - 1.32, h - 0.1, 0.051, main ? cream : red)
    ring(body, h - 0.1, h + 0.065, 0.075, brass, 0.027, true)
    for (let j = 0; j < 4; j++)
      ring(body, 0.06 + j * 0.26, 0.32 + j * 0.26, 0.07, j % 2 ? cream : red)
    for (const dy of [h - 0.12, h - 1.31, 1.26, 1.35])
      ring(metal, dy - 0.022, dy + 0.022, 0.078, brass)
    for (let j = 0; j < 3; j++) {
      const u = x + 0.56 * Math.sin(j * 2.094),
        v = z + 0.56 * Math.cos(j * 2.094),
        ground = f.ground(u, v)
      metal.rod(
        f(u, ground - 0.14, v),
        f(u, ground + 0.09, v),
        0.045,
        dark,
        6,
        0.05,
        true,
      )
      metal.rod(f(u, ground + 0.045, v), f(x, y + 1.32, z), 0.011, brass, 5)
    }
    cast(x, z, 0.15, h, 0, 0.95, 0.085)
  }
}

export function windMarkers(mesh) {
  const geo = mesh.geometry
  const { position: p, normal: n } = geo.attributes
  p.setUsage(DynamicDrawUsage)
  n.setUsage(DynamicDrawUsage)
  // The initial mesh points east. Include all possible fly positions.
  geo.boundingSphere.radius += 4.2
  const along = new Vector3(),
    up = new Vector3(),
    tmp = new Vector3()
  let last = -1
  return (eye, sand) => {
    if (!sand?.uWind || !sand.uSandTime) return
    const wind = sand.uWind.value,
      t = sand.uSandTime.value
    if (
      last >= 0 &&
      (t === last ||
        eye.distanceToSquared(geo.boundingSphere.center) > 110 ** 2)
    )
      return
    last = t
    const dx = wind.x,
      dz = wind.y
    for (let flag = 0; flag < 3; flag++) {
      const base = flag * rows * cols
      const x = p.getX(base),
        z = p.getZ(base),
        y = p.getY(base) - 0.575
      const step = (flag ? 1.82 : 2.04) / (cols - 1)
      const phase = 1.7 * flag - t * 6.4
      const sag = 0.25 + 0.07 * Math.sin(phase * 0.39)
      for (let row = 0; row < rows; row++) {
        const k = base + row * cols
        const v = row / (rows - 1) - 0.5
        let run = 0,
          previous = 0,
          height = -1.15 * v
        for (let j = 1; j < cols; j++) {
          const u = j / (cols - 1)
          const angle = phase + 6.7 * u + v * u
          const side =
            u * (0.145 * Math.sin(angle) + 0.027 * Math.sin(1.83 * angle))
          const h =
            -v * (1.15 - (flag ? 0.81 : 0.12) * u) -
            sag * u * u +
            0.044 * u * Math.cos(angle)
          // Advance along the wind only by the remaining length of the
          // strip after accounting for lateral folds and vertical sag.
          run += Math.sqrt(
            Math.max(
              0,
              step * step - (side - previous) ** 2 - (h - height) ** 2,
            ),
          )
          p.setXYZ(
            k + j,
            x + dx * run - dz * side,
            y + h,
            z + dz * run + dx * side,
          )
          previous = side
          height = h
        }
      }
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const k = base + row * cols + col
          along
            .fromBufferAttribute(p, col + 1 < cols ? k + 1 : k)
            .sub(tmp.fromBufferAttribute(p, col ? k - 1 : k))
          up.fromBufferAttribute(p, row ? k - cols : k).sub(
            tmp.fromBufferAttribute(p, row + 1 < rows ? k + cols : k),
          )
          along.cross(up).normalize()
          n.setXYZ(k, along.x, along.y, along.z)
        }
      }
    }
    for (const a of [p, n]) {
      a.clearUpdateRanges()
      a.addUpdateRange(0, count * a.itemSize)
      a.needsUpdate = true
    }
  }
}
