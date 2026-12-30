import { Vector3, Vector4, DataTexture, LinearFilter } from 'three/webgpu'
import { plumeMap } from './plume.js'
import { profiles } from './occlusion.js'

// Project the depth shell of the chosen body into a small light-space mask.
// Never move it with the camera. At low sun a world-space overhead mask would
// no longer line up with a steep slope or a chassis floating over a drop.
const n = 96
const wheelShapes = new Map()
function tyre(width, radius) {
  const id = width * 1000 + radius
  if (wheelShapes.has(id)) return wheelShapes.get(id)
  const points = []
  for (let k = -1; k <= 1; k++) {
    for (let j = 0; j < 7; j++) {
      const r = (radius * j) / 6
      for (let i = 0; i <= 6 * j; i++) {
        const angle = (2 * Math.PI * i) / (1 + j * 6)
        points.push(k * width, r * Math.sin(angle), r * Math.cos(angle))
      }
    }
  }
  const a = new Float32Array(points)
  wheelShapes.set(id, a)
  return a
}
function blur(dst, src, offset) {
  for (let j = 2; j < n - 2; j++)
    for (let i = 2; i < n - 2; i++) {
      const k = j * n + i
      dst[k] =
        (src[k - 2 * offset] +
          4 * src[k - offset] +
          6 * src[k] +
          4 * src[k + offset] +
          src[k + 2 * offset] +
          8) >>
        4
    }
}
export function silhouette(g) {
  const u = g.terrain.sand
  const pixels = new Uint8Array(n * n)
  const scratch = new Uint8Array(n * n)
  const packed = new Uint8Array(n * n * 4)
  const map = new DataTexture(packed, n, n)
  map.magFilter = map.minFilter = LinearFilter
  map.needsUpdate = true
  const h = new Vector4(0, 0, 0, 0),
    v = new Vector4(0, 0, 0, 0)
  const plume = plumeMap(g, n, packed, h, v)
  if (g.wakeLight) {
    g.wakeLight.plume = plume
    g.wakeLight.cover = pixels
  }
  u.uVeilScale = { value: 0 }
  u.uBodyMap = { value: map }
  u.uCastU = { value: h }
  u.uCastV = { value: v }
  const tyreX = new Vector4(),
    tyreZ = new Vector4(),
    tyreAO = new Vector4()
  const tread = new Vector4(),
    direction = new Vector3()
  u.uWheelAxis = { value: tread }
  u.uWheelX = { value: tyreX }
  u.uWheelZ = { value: tyreZ }
  u.uWheelShade = { value: tyreAO }
  const X = new Vector3(),
    Y = new Vector3(),
    sun = new Vector3(),
    lastSun = new Vector3()
  let frame,
    shape,
    stamp = -1
  const last = new Float32Array(5 * 16)
  function paint(points, node, origin) {
    const m = node.matrixWorld.elements
    const dx = m[12] - origin.x,
      dy = m[13] - origin.y,
      dz = m[14] - origin.z
    const ux = m[0] * h.x + m[1] * h.y + m[2] * h.z
    const uy = m[4] * h.x + m[5] * h.y + m[6] * h.z
    const uz = m[8] * h.x + m[9] * h.y + m[10] * h.z
    const vx = m[0] * v.x + m[1] * v.y + m[2] * v.z
    const vy = m[4] * v.x + m[5] * v.y + m[6] * v.z
    const vz = m[8] * v.x + m[9] * v.y + m[10] * v.z
    const baseX = 0.5 + dx * h.x + dy * h.y + dz * h.z
    const baseY = 0.5 + dx * v.x + dy * v.y + dz * v.z
    for (let i = 0; i < points.length; i += 3) {
      const x = points[i],
        y = points[i + 1],
        z = points[i + 2]
      const a = ((baseX + x * ux + y * uy + z * uz) * n) | 0
      const b = ((baseY + x * vx + y * vy + z * vz) * n) | 0
      if (a < 3 || b < 3 || a >= n - 3 || b >= n - 3) continue
      const k = a + b * n
      pixels[k - 1] = pixels[k] = pixels[k + 1] = 255
      pixels[k - 1 + n] = pixels[k + n] = pixels[k + 1 + n] = 255
      pixels[k - 1 - n] = pixels[k - n] = pixels[k + 1 - n] = 255
    }
  }
  // Test only relative offsets. On level sand with fixed steering and sun
  // direction, the last shadow remains valid even on a fast-moving car.
  function moved(node, index, pos, write) {
    const m = node.matrixWorld.elements
    const start = 16 * index
    for (let i = 0; i < 15; i++) {
      const value =
        m[i] - (i < 12 ? 0 : i === 12 ? pos.x : i === 13 ? pos.y : pos.z)
      if (write) last[start + i] = value
      else if (Math.abs(last[start + i] - value) > (i < 12 ? 0.008 : 0.024))
        return true
    }
    return false
  }
  function cast() {
    const { root, wheels } = g.view
    const shell = root.children[0].children[0]
    const cloud = profiles.get(shell)
    const p = g.renderPos,
      dir = g.sunDir
    h.w =
      root.visible && (!g.extreme.destroyed || g.wear?.towProgress >= 0) ? 1 : 0
    // Keep contact shade locked to the interpolated contact, even on a
    // steep slope. The silhouette above is a projection toward the sun and
    // cannot replace local sky occlusion under the weight-bearing tread.
    tyreAO.set(0, 0, 0, 0)
    const replay = g.highlights?.state
    const contacts = replay?.wheels || g.visualContacts
    if (h.w && !g.choosing && contacts) {
      // Front and rear wheel planes diverge in countersteer. Project the
      // tread along each axle rather than using a round spot under the car.
      for (const i of [0, 2]) {
        const a = contacts[i]?.steer || 0
        direction
          .set(Math.sin(a), 0, Math.cos(a))
          .applyQuaternion(root.quaternion)
        direction.y = 0
        direction.normalize()
        tread.setComponent(i, direction.x)
        tread.setComponent(i + 1, direction.z)
      }
      const bike = g.settings.vehicle.body === 'moto'
      for (let i = 0; i < 4; i += bike ? 2 : 1) {
        const w = contacts[i],
          b = bike ? contacts[i + 1] : w
        if (!w?.contact || !b?.contact) continue
        const press =
          replay?.wheels[i]?.press ?? g.vehicle.soil?.wheels[i]?.press ?? 1
        tyreX.setComponent(i, (w.contactX + b.contactX) * 0.5)
        tyreZ.setComponent(i, (w.contactZ + b.contactZ) * 0.5)
        // The rubber still occludes the sky when the spring unloads.
        // Fade only the compression-dependent portion while in contact.
        const contact = 0.68 + 0.32 * Math.min(1.42, Math.max(0, press))
        tyreAO.setComponent(i, (bike ? 0.37 : 0.47) * contact)
      }
    }
    v.w = 0
    if (g.wakeLight) g.wakeLight.body = false
    const shadeDust =
      g.wakeLight && (g.vehicle.telemetry.speed > 1.5 || g.highlights?.active)
    if (
      !cloud?.length ||
      !h.w ||
      (g.rig.sun.castShadow && !shadeDust) ||
      dir.y < 0.008
    ) {
      stamp = -1
      return
    }
    if (g.wakeLight) g.wakeLight.body = true
    v.w = g.rig.sun.castShadow ? 0 : 1
    if (frame !== shell) {
      frame = shell
      stamp = -1
      const body = g.settings.vehicle.body
      shape =
        body === 'moto'
          ? tyre(0.087, 0.345)
          : body === 'buggy'
            ? tyre(0.153, 0.36)
            : tyre(0.161, 0.425)
    }
    const air =
      (g.highlights?.state?.telemetry || g.vehicle.telemetry).wheelsOnGround ===
      0
        ? 1
        : 0
    let dirty =
      stamp !== air ||
      lastSun.distanceToSquared(dir) > 0.000016 ||
      moved(shell, 0, p, false)
    for (let i = 0; !dirty && i < wheels.length; i++)
      dirty = moved(wheels[i], i + 1, p, false)
    if (!dirty) return
    lastSun.copy(dir)
    sun.copy(dir).normalize()
    stamp = air
    if (Math.abs(sun.y) > 0.9999) X.set(1, 0, 0)
    else X.set(sun.z, 0, -sun.x).normalize()
    Y.crossVectors(sun, X).normalize()
    const k = 1 / (wheels.length === 2 ? 3.84 : 6.38)
    h.set(X.x * k, X.y * k, X.z * k, 1)
    v.set(Y.x * k, Y.y * k, Y.z * k, v.w)
    pixels.fill(0)
    moved(shell, 0, p, true)
    paint(cloud, shell, p)
    for (let i = 0; i < wheels.length; i++) {
      moved(wheels[i], i + 1, p, true)
      paint(shape, wheels[i], p)
    }
    blur(scratch, pixels, 1)
    blur(pixels, scratch, n)
    if (air) {
      blur(scratch, pixels, 1)
      blur(pixels, scratch, n)
    }
    for (let k = 0; k < pixels.length; k++) packed[4 * k] = pixels[k]
    return true
  }
  return () => {
    const body = cast()
    const veil = plume.update()
    u.uVeilScale.value = plume.scale
    if (body || veil) map.needsUpdate = true
  }
}
