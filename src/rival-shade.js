import { Vector3, Quaternion, Color } from 'three/webgpu'

// Project two body volumes onto the actual heightfield. The ground mesh
// is a short strip running away from the sun, and each sample casts back
// toward it. Camera direction has no effect on the result. Wheel contact
// is handled separately by the compact shadow under each chassis.
const sat = (x) => Math.max(0, Math.min(1, x))
const inv = (x) => 1 / (Math.abs(x) < 0.0005 ? 0.0005 : x)

export function rivalShade(g, height, point, join) {
  const local = new Vector3(),
    sun = new Vector3(),
    rotation = new Quaternion()
  const umber = new Color(0.031, 0.014, 0.009)
  let ix, iy, iz
  function box(x, y, z, a, b, c) {
    // Slab interval in light space. A narrow penumbra keeps the shadow
    // calm across the 2 metre terrain triangulation on a phone.
    const tx = -x * ix,
      ty = -y * iy,
      tz = -z * iz
    const rx = a * Math.abs(ix),
      ry = b * Math.abs(iy),
      rz = c * Math.abs(iz)
    const lo = Math.max(0.012, tx - rx, ty - ry, tz - rz)
    const hi = Math.min(42, tx + rx, ty + ry, tz + rz)
    return sat((hi - lo) * 1.48)
  }
  return (pose, fade, kind, distance, offset) => {
    const light = g.sunDir,
      center = pose.position
    const day = sat((light.y - 0.001) * 9)
    const shadow =
      day *
      fade *
      sat((85 - distance) / 36) *
      g.wakeLight.terrain(center.x, center.y + 0.6, center.z)
    if (shadow < 0.03) return
    rotation.copy(pose.rotation).invert()
    sun.copy(light).applyQuaternion(rotation)
    ix = inv(sun.x)
    iy = inv(sun.y)
    iz = inv(sun.z)
    const horizontal = Math.hypot(light.x, light.z)
    const dx = horizontal > 0.001 ? light.x / horizontal : 1,
      dz = horizontal > 0.001 ? light.z / horizontal : 0
    const h = height(center.x, center.z)
    const lift = Math.max(0, center.y - h - 1.07)
    const half = kind === 2 ? 2.14 : 3.06
    const width = distance > 41 ? 10 : 16
    const start = -half
    const end = Math.min(
      24,
      half + ((lift + 2.83) * horizontal) / Math.max(0.07, light.y),
    )
    const length = Math.min(
      distance > 41 ? 22 : 42,
      Math.ceil((end - start) * 2.68),
    )
    const lane = width + 1
    for (let j = 0; j <= length; j++) {
      const r = start + ((end - start) * j) / length
      const cx = center.x - r * dx,
        cz = center.z - r * dz
      const exposure = shadow * sat((end - r) * 0.57)
      for (let i = 0; i <= width; i++) {
        const a = half * ((2 * i) / width - 1)
        const x = cx + dz * a,
          z = cz - dx * a
        const y = height(x, z)
        local
          .set(x - center.x, y - center.y, z - center.z)
          .applyQuaternion(rotation)
        const open = kind === 2
        const base = box(
          local.x,
          local.y + 0.099,
          local.z,
          open ? 0.812 : 1.025,
          open ? 0.537 : 0.589,
          open ? 1.61 : 2.37,
        )
        const roof =
          base > 0.98
            ? 0
            : box(
                local.x,
                local.y - 0.645,
                local.z + (kind === 1 ? 0.428 : -0.245),
                open ? 0.715 : 0.906,
                open ? 0.221 : 0.426,
                kind === 1 ? 1.754 : open ? 0.817 : 1.202,
              )
        let alpha = Math.max(base, roof)
        if (alpha < 0.96 && local.y < -0.37)
          alpha = Math.max(
            alpha,
            box(
              local.x,
              local.y + 0.69,
              local.z,
              open ? 0.946 : 1.01,
              0.252,
              open ? 1.29 : 1.63,
            ),
          )
        const k = offset + j * lane + i
        if (j && i < width) join(k - lane, k)
        point(x, y + 0.036, z, 0.5, 0.5, umber, 0.65 * alpha * exposure)
      }
    }
  }
}
