import { hollow, yieldDepth, scrapeChassis } from './dig.js'
import { treadFill } from './tread-fill.js'
import { moveBerm, releaseBerm } from './berm.js'
import { driveWheel } from './rotation.js'
// A shallow, yielding surface under Rapier's suspension rays. Depth is in
// metres. Loads are measured in multiples of static corner weight, forces
// in N and removal of kinetic energy in W. This is a reduced-order model
// for loose, dry sand. The firm ground tyre model remains Rapier's.
const unit = (x) => Math.max(0, Math.min(1, x))
const corner = () => ({
  flow: 0,
  load: 0,
  shear: 0,
  bank: 0,
  area: 0,
  ridge: 0,
  face: 0,
  shed: 0,
  plough: 0,
  cut: 0,
  slide: 0,
  forward: 0,
  work: 0,
  ground: 0,
  packed: 0,
  side: 0,
  scour: 0,
  sink: 0,
  press: 0,
  loose: 0,
  rotation: 0,
  rolling: false,
  treadSpeed: 0,
  turn: 0,
  spinSlip: 0,
  brakeSlip: 0,
  churn: 0,
  fill: 0,
})
const vector = () => ({ x: 0, y: 0, z: 0 })

// Sample in front of the footprint to avoid feeding the depression that is
// *currently* being cut back into that tyre. The following axle still finds
// the compressed base and a raised shoulder left by the front axle.
function sample(bed, x, z, w) {
  let h = 0,
    p = 0
  const a = x * 4,
    b = z * 4,
    i = Math.floor(a),
    j = Math.floor(b)
  const x1 = a - i,
    z1 = b - j,
    k = (i + 32768) * 65536 + 32768 + j
  for (let c = 0; c < 4; c++) {
    const m = bed.marks.get(k + (c & 1) * 65536 + (c >> 1))
    if (!m) continue
    const age = unit((bed.time - m.time - 100) / 140)
    const f =
      (c & 1 ? x1 : 1 - x1) *
      (c & 2 ? z1 : 1 - z1) *
      (1 - age * age * (3 - 2 * age))
    h += m.depth * f
    p += m.packed * f
  }
  w.ground = h
  w.packed = p
}

export function enableSoil(car, bed) {
  const wheels = Array.from({ length: 4 }, corner)
  const J = vector(),
    T = vector(),
    X = vector()
  const api = {
    wheels,
    hx: 0,
    belly: 0,
    churn: 0,
    compression: 0,
    transfer: 0,
    loosePocket: 0,
    hz: 1,
    drag: 0,
    bank: 0,
    heave: 0,
    work: 0,
    lateral: 0,
    ridge: 0,
    resistance: 0,
    discharge: 0,
    side: 0,
    reset,
    begin,
    solve,
    drive,
    apply,
  }
  car.soil = api
  let dt,
    forward,
    up,
    v,
    omega,
    speed,
    input,
    weight,
    mass,
    softScale,
    airing,
    footprint

  let previousX = 0,
    previousZ = 0,
    stable = false
  function reset() {
    api.belly = api.churn = api.compression = api.transfer = api.loosePocket = 0
    stable = false
    for (const w of wheels) Object.assign(w, corner())
    car.sandSink.fill(0)
    car.contactSurfaceHeight.fill(0)
    api.ridge = api.resistance = api.discharge = 0
    api.drag = api.bank = api.heave = api.work = api.lateral = api.side = 0
  }
  function begin(step, ctrl, B, Q, t, E) {
    dt = step
    input = ctrl
    const inv = 1 / Math.max(0.01, Math.hypot(B.x, B.z))
    api.hx = B.x * inv
    api.hz = B.z * inv
    forward = B
    up = Q
    X.x = Q.y * B.z - Q.z * B.y
    X.y = Q.z * B.x - Q.x * B.z
    X.z = Q.x * B.y - Q.y * B.x
    v = t
    speed = E
    omega = car.body.angvel()
    api.churn = api.loosePocket = 0
    api.belly *= Math.exp(-dt * 9)
    api.compression *= Math.exp(-dt * 14)
    // Lag the shearing stress behind lateral acceleration. The suspension
    // already carries the vertical load, so only bias tyre contact pressure.
    const accel = stable
      ? ((v.x - previousX) * X.x + (v.z - previousZ) * X.z) /
        Math.max(0.001, dt)
      : 0
    api.transfer +=
      (Math.max(-1, Math.min(1, accel / 9.8)) - api.transfer) *
      (1 - Math.exp(-dt * 8))
    previousX = v.x
    previousZ = v.z
    stable = true
    mass = car.tuning.mass
    weight = mass * car.tuning.gravity * 0.25
    softScale = car.tyreSoftnessScale
    airing = (softScale - 0.65) / 0.35
    // The buggy carries less weight on broader paddles. The bike has
    // two very narrow tyres with a shared pair of rays per axle.
    footprint = mass < 400 ? 0.78 : mass < 1000 ? 0.72 : mass > 2400 ? 1.11 : 1
    J.x = J.y = J.z = T.x = T.y = T.z = 0
    api.ridge = api.resistance = api.discharge = 0
    api.bank = api.heave = api.work = api.lateral = api.side = 0
  }
  function drive(i, force, brake) {
    const w = wheels[i],
      ray = car.wheels[i]
    const radius = mass < 400 ? (i < 2 ? 0.35 : 0.33) : mass < 1000 ? 0.4 : 0.42
    const output = driveWheel(
      w,
      dt,
      ray.contact,
      force,
      brake,
      i < 2 ? 0 : input.handbrake,
      weight,
      radius,
    )
    w.turn = w.rotation * radius
    w.fill = treadFill(w, dt, ray.contact)
    return output
  }
  function solve(i, contact, softness) {
    const w = wheels[i],
      ray = car.wheels[i]
    if (!contact) {
      releaseBerm(w)
      w.flow =
        w.load =
        w.forward =
        w.side =
        w.slide =
        w.work =
        w.press =
        w.scour =
        w.sink =
        w.ground =
        w.packed =
          0
      w.shear = w.bank = w.cut = 0
      car.contactSurfaceHeight[i] = car.sandSink[i] = 0
      return 0
    }
    // Reconstruct the lever from suspension geometry. The ray's cached
    // world position is one simulation step old by the next update.
    const y = ray.y - 0.42 + car.sandSink[i] + car.tuning.comHeight
    const rx = X.x * ray.x + up.x * y + forward.x * ray.z
    const ry = X.y * ray.x + up.y * y + forward.y * ray.z
    const rz = X.z * ray.x + up.z * y + forward.z * ray.z
    const vx = v.x + omega.y * rz - omega.z * ry
    const vy = v.y + omega.z * rx - omega.x * rz
    const vz = v.z + omega.x * ry - omega.y * rx
    const nx = ray.normalX,
      ny = ray.normalY,
      nz = ray.normalZ
    const angle = i < 2 ? car.steerAngle : 0
    const sn = Math.sin(angle),
      cs = Math.cos(angle)
    const ax = forward.x * cs + X.x * sn,
      ay = forward.y * cs + X.y * sn,
      az = forward.z * cs + X.z * sn
    let sx = ny * az - nz * ay,
      sy = nz * ax - nx * az,
      sz = nx * ay - ny * ax
    const len = 1 / Math.sqrt(Math.max(1e-6, sx * sx + sy * sy + sz * sz))
    sx *= len
    sy *= len
    sz *= len
    const fx = sy * nz - sz * ny,
      fy = sz * nx - sx * nz,
      fz = sx * ny - sy * nx
    const u = (w.forward = vx * fx + vy * fy + vz * fz)
    const s = (w.side = vx * sx + vy * sy + vz * sz)
    const fwd = Math.abs(u),
      side = Math.abs(s)
    const pace = Math.sqrt(s * s + u * u)
    const bike = mass < 400,
      partner = car.wheels[i ^ 1]
    const cx =
      bike && partner.contact
        ? (ray.contactX + partner.contactX) * 0.5
        : ray.contactX
    const cz =
      bike && partner.contact
        ? (ray.contactZ + partner.contactZ) * 0.5
        : ray.contactZ
    const probe = 0.41 / Math.max(pace, 2)
    sample(
      bed,
      cx + probe * (u * fx + s * sx),
      cz + probe * (u * fz + s * sz),
      w,
    )
    car.contactSurfaceHeight[i] = w.ground

    // Reject landing spikes in the slow pressure state. Keep some of the
    // instantaneous normal load to let the first bite mark the landing site.
    const raw = Math.min(
      3.2,
      Math.max(0, car.controller.wheelSuspensionForce(i) / weight),
    )
    w.load += (raw - w.load) * (1 - Math.exp(-dt * (raw > w.load ? 19 : 13)))
    const impact = Math.max(0, -(vx * nx + vy * ny + vz * nz))
    // The contact cache belongs to the previous step. Predict no more
    // than 12 cm of compression from motion into the supporting normal.
    const travel =
      ray.compression * car.tuning.suspensionRest + Math.min(0.12, impact * dt)
    const stop = unit((travel / car.tuning.suspensionTravel - 0.66) / 0.34)
    const bump = stop * stop * unit(impact / 4)
    api.compression = Math.max(api.compression, bump)
    const shift =
      car.sandMode && !bike ? 1 - 0.133 * api.transfer * Math.sign(ray.x) : 1
    const load = (w.load * 0.72 + raw * 0.28) * shift
    const pocket =
      car.sandMode && softness > 0.14
        ? yieldDepth(hollow(cx, cz), pace, softScale, w.packed) *
          unit(softness * 2.5)
        : 0
    api.loosePocket += pocket * 0.25
    softness = unit(softness + (1 - softness) * pocket * 0.49)
    api.churn += 0.25 * w.churn
    const press = (w.press = Math.sqrt(load))
    const loose = (w.loose = softness * (1 - 0.49 * w.packed))
    const soft = loose * (0.43 + 0.57 * softScale)
    // Sideways motion moves the grains through the patch. The sand wedge
    // requires finite lateral travel to grow, and collapses as the car
    // straightens or changes direction. A reversal must clear the old lip.
    const threshold = 1.4 + 0.112 * fwd
    const lateral = s / Math.sqrt(s * s + threshold * threshold)
    const reverse = w.shear * s < 0
    w.shear +=
      (lateral - w.shear) *
      (1 - Math.exp(-dt * (6 + pace * 0.35 + side * 1.1 + (reverse ? 14 : 0))))
    const scrape = unit((Math.abs(w.shear) - 0.08) * 1.15) * unit(side * 0.51)
    const push = scrape * Math.min(1.37, press) * unit(loose * 1.35)
    w.bank +=
      (push - w.bank) *
      (1 -
        Math.exp(
          -dt *
            (reverse ? 26 : push > w.bank ? 4 + 1.22 * side : 3 + 0.21 * fwd),
        ))
    // Slip energy from the preceding force step persists until the
    // contact has crossed the loose material under the patch.
    const spin = Math.max(
      0.66 * w.spinSlip,
      unit(input.throttle) * (1 - unit(pace / 6)),
    )
    const lock =
      Math.max(
        w.brakeSlip,
        input.brake * 0.47,
        i < 2 ? 0 : input.handbrake * 0.74,
      ) * unit(pace / 5)
    w.slide = lateral
    w.scour = unit(Math.max(scrape, 0.82 * w.bank, lock, spin))
    const bearing = (0.013 + 0.044 * softness) * (1 + 0.22 * airing) * footprint
    const digging =
      pocket * (0.016 + 0.018 * spin) +
      soft * (0.052 * w.bank + 0.02 * scrape + 0.026 * spin + 0.011 * lock)
    const depth =
      (bearing + digging) * Math.min(1.76, press) * unit(softness * 7)
    // Never accumulate a previous axle's entire depth on top of a new
    // footprint. A packed line offers a firmer floor and less rolling loss.
    const floor = Math.max(0, -w.ground)
    const support = Math.max(depth, floor) + 0.18 * Math.min(depth, floor)
    // The last 24 mm stiffen progressively against the compact base.
    // A hard clamp made both wheels hit the same stop at peak corner load.
    w.cut =
      support < 0.09
        ? support
        : 0.09 + 0.024 * (1 - Math.exp(-(support - 0.09) / 0.024))
    moveBerm(w, dt, loose, sy, car.tuning.gravity, weight, bike ? 0.34 : 0.42)
    api.ridge = Math.max(api.ridge, w.ridge)
    api.discharge += 0.25 * w.shed
    api.resistance += w.plough / mass
    const target = Math.max(-0.056, w.cut - Math.max(0, w.ground) * 0.73)
    const rate =
      target > w.sink ? 14 + Math.min(9, side) : 8 + Math.min(7, pace * 0.31)
    w.sink += (target - w.sink) * (1 - Math.exp(-dt * rate))
    car.sandSink[i] = w.sink
    api.bank += w.bank * 0.25
    api.heave += w.sink * 0.25
    api.side += w.bank * w.shear * 0.25

    // A rolling tyre feels mostly compaction drag. A sliding tyre also
    // bulldozes a broad strip of sand out of its path. Oppose the actual
    // contact velocity on both tangents, never the vertical landing speed.
    const effective = weight * Math.min(2.05, load) * unit(raw * 3)
    const roll =
      car.tuning.sinkDrag *
      0.25 *
      softScale *
      loose *
      (1 + 0.3 * (1 - unit(pace / 8))) *
      Math.min(1.55, load)
    // A shallow, wide paddle sheds the wedge faster than a tall SUV
    // sidewall. The powered rear axle opposes further yaw as it loads.
    const light = mass < 1000
    // The loaded outside wheels of a heavy vehicle build a taller berm.
    // A light chassis skims the lip sooner, especially at the front axle.
    const loadBias = unit((mass - 1200) / 1350)
    const bite = bike ? 1 : light ? 0.94 : 1 + 0.14 * loadBias * unit(press)
    const bank =
      w.bank *
      bite *
      soft *
      (bike ? 0.44 : light ? 0.49 : 1) *
      (i < 2 ? (light ? 0.64 : 0.91) : light ? 1.28 : 1.09)
    const resist = bank * (0.49 + 0.51 * unit(w.sink * 11))
    const longDrag =
      roll +
      effective *
        (pocket * 0.156 +
          0.125 * resist +
          0.03 * w.scour * soft +
          0.067 * soft * w.brakeSlip)
    const wall = w.plough * unit(raw * 3) * (bike ? 0.23 : light ? 0.31 : 0.69)
    const sideDrag =
      wall +
      effective * ((light ? 0.214 : 0.198) * resist + 0.04 * soft * scrape)
    const dragU = (-longDrag * u) / Math.max(1.7, fwd)
    const dragS = (-sideDrag * s) / Math.max(2.2, side)
    w.work = -(dragU * u + dragS * s)
    // The plume has a dense base from displaced grains, plus a smaller
    // fraction lofted by the tread. Normalise power to corner weight so
    // the pickup and the bike can both leave an energetic wake.
    const flow = unit(w.work / (weight * 3.16))
    w.flow = unit(
      0.53 * flow +
        0.41 * w.bank +
        0.21 * w.scour * loose +
        0.13 * unit(press) +
        0.29 * w.churn +
        0.143 * w.shed,
    )
    api.work += w.work
    api.lateral += dragS / mass
    // Progressive bump stop. Damping only acts while that corner compresses.
    const damper = car.sandMode ? bump * weight * 1.33 : 0
    const jx = (dragU * fx + dragS * sx + damper * nx) * dt
    const jy = (dragU * fy + dragS * sy + damper * ny) * dt
    const jz = (dragU * fz + dragS * sz + damper * nz) * dt
    api.work += damper * impact
    J.x += jx
    J.y += jy
    J.z += jz
    T.x += ry * jz - rz * jy
    T.y += rz * jx - rx * jz
    T.z += rx * jy - ry * jx
    return w.sink
  }
  function apply() {
    if (car.sandMode) scrapeChassis(car, bed, api, v, up, J, dt)
    api.drag = api.work / (mass * Math.max(1, speed))
    if (api.work > 0) {
      car.body.applyImpulse(J, true)
      car.body.applyTorqueImpulse(T, true)
    }
  }
  return api
}
