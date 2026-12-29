import { Color, Vector3 } from 'three/webgpu'

const sat = (x) => Math.min(1, Math.max(0, x))

// A short terrain-following spot for each competitor. Use the existing
// projected effects mesh. Six additional shadow-casting spotlights would
// add significant work to every surface, even objects behind the lamps.
export function rivalLamps(g, height, point, join) {
  const side = new Vector3(),
    forward = new Vector3(),
    up = new Vector3()
  const warm = new Color(0.73, 0.309, 0.135),
    red = new Color(0.83, 0.012, 0.003)
  return (p, fade, kind, distance, offset) => {
    const night =
      sat(((g.timeOfDay?.state?.night || 0) - 0.17) * 2.07) *
      fade *
      sat((45 - distance) / 18)
    if (night < 0.01) return
    const o = p.position
    side.set(1, 0, 0).applyQuaternion(p.rotation)
    forward.set(0, 0, 1).applyQuaternion(p.rotation)
    up.set(0, 1, 0).applyQuaternion(p.rotation)
    const front = kind === 2 ? 1.34 : 2.42
    const rear = [2.54, 2.43, 1.46][kind]
    const spread = kind === 2 ? 0.54 : 0.86
    let flood = night * 0.39
    for (let j = 0; j <= 10; j++) {
      const v = j / 10,
        d = 0.54 + v * 17
      const x = o.x + forward.x * (d + front)
      const z = o.z + forward.z * (d + front)
      const half = spread + 0.254 * d
      const y = o.y + forward.y * (d + front) - 0.127 * d
      let reach = 1
      for (let i = 0; i < 5; i++) {
        const a = i * 0.25
        const r = (a * 2 - 1) * half
        const u = x + side.x * r,
          w = z + side.z * r
        const h = height(u, w)
        const gap = (y + side.y * r - h) / (0.13 + d * 0.207)
        const gate = sat(1.16 - Math.abs(gap))
        const split = 1 - 0.36 * (1 - v) * (i === 2 ? 1 : 0)
        const visible = gate * split * sat((d - 1.12) * 0.51)
        if (i === 2) reach = sat((gap + 1.1) * 1.8)
        if (i < 4 && j) join(offset - 5, offset)
        point(
          u,
          h + 0.057,
          w,
          0.343 + a * 0.314,
          0.027 + v * 0.946,
          warm,
          visible * flood,
        )
        offset++
      }
      flood *= reach
    }
    // Warm red wash from both tails stays close to the body.
    const back = night * (0.107 + 0.29 * p.brake)
    for (let l = -1; l <= 1; l += 2) {
      for (let j = 0; j <= 3; j++)
        for (let i = 0; i <= 2; i++) {
          const across = spread * l + (i - 1) * 0.76
          const along = rear + j * 0.73
          const x = o.x + side.x * across - forward.x * along
          const z = o.z + side.z * across - forward.z * along
          const h = height(x, z)
          const range = o.y + side.y * across - forward.y * along - h
          if (i < 2 && j) join(offset - 3, offset)
          point(
            x,
            h + 0.04,
            z,
            0.343 + 0.157 * i,
            0.025 + 0.315 * j,
            red,
            back * sat((2.15 - range) * 0.94),
          )
          offset++
        }
    }
  }
}
