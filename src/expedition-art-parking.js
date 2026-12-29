import * as T from 'three/webgpu'
import { readGrid, rivalCar } from './rival-cars.js'
import {
  Batch,
  local,
  pool,
  groundMaterial,
  tau,
} from './expedition-art-mesh.js'

// A lifted wheel has a turned AT shoulder and a recessed five-spoke dish.
// The display row is at least 24 m from the course centre. All nine tyres
// (including the tailgate spare) share one compact indexed geometry.
const radius = 0.451
function showWheel() {
  const mesh = new Batch(),
    n = 14
  const profile = [
    [-0.16, 0.286, 0x151617],
    [-0.177, 0.374, 0x232021],
    [-0.136, 0.441, 0x21201f],
    [-0.097, radius, 0x151617],
    [0.097, radius, 0x151617],
    [0.136, 0.441, 0x21201f],
    [0.177, 0.374, 0x232021],
    [0.16, 0.286, 0x151617],
  ]
  for (let j = 0; j < profile.length; j++) {
    const [x, r, c] = profile[j]
    for (let i = 0; i < n; i++) {
      const a = (i * tau) / n
      const k = mesh.v([x, Math.cos(a) * r, Math.sin(a) * r], c)
      if (j) {
        const next = i === n - 1 ? k + 1 - n : k + 1
        mesh.join(k - n, next - n, next, k)
      }
    }
  }
  for (const sign of [-1, 1]) {
    mesh.rod([0, 0, 0], [sign * 0.155, 0, 0], 0.285, 0x212124, n, 0.286, true)
    mesh.rod(
      [sign * 0.155, 0, 0],
      [sign * 0.182, 0, 0],
      0.091,
      0x9f9891,
      8,
      0.072,
      true,
    )
    for (let i = 0; i < 5; i++) {
      const a = (i * tau) / 5
      const side = (x, r, b) => [
        x * sign,
        r * Math.cos(a + b),
        r * Math.sin(a + b),
      ]
      const pts = [
        side(0.174, 0.08, -0.51),
        side(0.159, 0.267, -0.115),
        side(0.159, 0.267, 0.115),
        side(0.174, 0.08, 0.51),
      ]
      if (sign < 0) pts.reverse()
      mesh.face(...pts, 0xbcb7b1)
    }
  }
  return mesh.geometry()
}

const Y = new T.Vector3(0, 1, 0)
function park(site, s, side, body, shadow) {
  const origin = site.course.point(s, side * (site.course.width + 7.33))
  // Angle the nose slightly towards approaching players. Fit the chassis
  // to local grade, then seat each wheel independently on the sand.
  const turn = -side * Math.PI * 0.5 - side * 0.545
  const f = local(origin, site.floor, turn)
  const normal = new T.Vector3(
    (f.ground(-0.8, 0) - f.ground(0.8, 0)) / 1.6,
    1,
    (f.ground(0, -1.45) - f.ground(0, 1.45)) / 2.9,
  ).normalize()
  const rotation = new T.Quaternion().setFromAxisAngle(Y, origin.yaw + turn)
  rotation.multiply(new T.Quaternion().setFromUnitVectors(Y, normal))
  const position = new T.Vector3().fromArray(f(0, 1.16 / normal.y, 0))
  const p = new T.Vector3()
  const heights = body.wheels.map((w) => {
    let h = -0.727
    for (let i = 0; i < 3; i++) {
      p.set(w.x, h, w.z).applyQuaternion(rotation).add(position)
      h += (site.floor(p.x, p.z) + (radius - 0.019) / normal.y - p.y) / normal.y
    }
    pool(shadow, f, w.x, w.z, 0.54, 0.58, 0x17100e, 0.7, 4)
    return h
  })
  pool(shadow, f, 0, 0, 1.67, 3.79, 0x200f0b, 0.83, 8, 0.98)
  site.contacts?.parked(position, rotation)
  return {
    position,
    rotation,
    heights,
    brake: 0,
    steer: 0.08 * side,
    travel: 0,
  }
}

export function showTrucks(site) {
  if (typeof window === 'undefined' || !window.shamalAsset) return
  // Existing race bodies, loaded only for the festival. Keep one display
  // pair and retarget it between the three distant viewing terraces.
  const url = window.shamalAsset('/field/grid.mesh')
  site.load(
    fetch(url).then((response) => {
      if (!response.ok) throw Error('Display vehicles unavailable')
      return response.arrayBuffer()
    }),
    (raw) => {
      const bodies = readGrid(raw)
      bodies.pop().geo.dispose()
      const wheel = site.own(showWheel())
      const pair = new T.Group()
      pair.name = 'Festival · lifted 4x4s'
      const cars = bodies.map((body, i) => {
        const car = rivalCar(body, i, wheel)
        for (const part of car.root.children) {
          const m = site.own(part.material)
          if (m.map) site.own(m.map)
          if (m.emissiveMap) site.own(m.emissiveMap)
          m.transparent = false
          part.receiveShadow = true
          part.castShadow = !site.mobile
        }
        pair.add(car.root)
        return car
      })
      const material = site.own(groundMaterial())
      const parks = [
        [62, -1],
        [449, 1],
        [796, -1],
      ].map(([center, side]) => {
        const shadow = new Batch(true)
        const poses = bodies.map((b, i) =>
          park(site, center + (i - 0.5) * 7.5, side, b, shadow),
        )
        const shade = shadow.mesh(material, 'Tyre footprints')
        shade.renderOrder = 1
        pair.add(shade)
        return { center, poses, shade }
      })
      let last,
        brightness = -1
      function update(time, s, wall, night) {
        const field = parks.find((p) => Math.abs(p.center - s) < 139)
        pair.visible = !!field
        if (!field) return
        const running = Math.round(night * 32)
        if (field === last && brightness === running) return
        last = field
        brightness = running
        for (const p of parks) p.shade.visible = field === p
        for (let i = 0; i < cars.length; i++)
          cars[i].update(field.poses[i], 1, night)
      }
      site.add(pair, 0, Infinity)
      site.motion.push(update)
      update(0, 0, -120, site.g.timeOfDay?.state?.night || 0)
    },
  )
}
