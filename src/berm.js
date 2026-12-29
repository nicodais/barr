// Dry granular wall carried on the leading side of a sliding tyre.
// State is cross-sectional area (m² per metre of the contact's length).
// Swept depth supplies the wall. Grains drain along its toe, especially
// downhill, and a turn reversal leaves the previous shoulder behind.
const unit = (x) => Math.min(1, Math.max(0, x))
const repose = 0.625 // tan(32°)
const passive = 3.25 // (1 + sin(phi)) / (1 - sin(phi))
const density = 1540 // dry bulk density, kg/m³

export function releaseBerm(w) {
  w.area = 0
  w.ridge = 0
  w.face = 0
  w.shed = 0
  w.plough = 0
}
export function moveBerm(w, dt, softness, grade, gravity, weight, radius) {
  if (softness <= 0.001 || w.press < 0.015) {
    releaseBerm(w)
    return
  }
  const side = Math.abs(w.side)
  const sign = Math.sign(w.side)
  const travel = side * dt
  // A change of slip sign does not transport a berm through the wheel.
  if (sign * w.face < 0 && side > 0.38) releaseBerm(w)
  if (side > 0.38) w.face = sign
  const climb = Math.max(-0.6, Math.min(0.6, grade * w.face))
  const cohesion = unit(0.23 + 1.04 * softness)
  const bearing = unit(w.press)
  const cut = Math.max(0, w.cut - Math.max(0, -w.ground) * 0.58)
  const feed =
    travel *
    cut *
    cohesion *
    unit(side / 3.3) *
    bearing *
    (0.104 + 0.129 * unit(w.bank)) *
    (1 + 0.39 * climb)
  const outflow =
    1.82 +
    0.071 * Math.abs(w.forward) +
    3.8 * Math.max(0, -climb) +
    5.7 * (1 - unit(side * 0.56))
  const old = w.area
  const maxHeight = 0.042 + 0.155 * unit(w.bank * 1.19) * bearing
  const tangent = repose + 0.37 * climb
  const capacity = (0.5 * maxHeight * maxHeight) / tangent
  w.area = Math.min(capacity, (old + feed) / (1 + dt * outflow))
  w.ridge = Math.sqrt(2 * tangent * w.area)
  w.shed = unit((old + feed - w.area) / (0.152 * dt))
  // Integrate the triangular passive pressure over the immersed length
  // of the sidewall. Force is bounded by the normal load, so a small buggy
  // skipping over a crest cannot be tripped by an unloaded corner.
  const height = w.ridge + cut * 0.88 + Math.max(0, w.ground) * 0.85
  const edge = 2 * Math.sqrt(Math.max(0, cut * (2 * radius - cut)))
  const pressure = 0.5 * density * gravity * passive * height * height
  const force = pressure * edge * cohesion * unit(side * 0.85)
  w.plough = Math.min(weight * 0.205 * Math.min(1.44, w.load), force)
}
