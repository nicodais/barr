import { layoutPicker, useButtons, hasPreference } from './touch-layout.js'
import { tr } from './experience.js'
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(x, a))
const approach = (a, b, step) => a + clamp(b - a, -step, step)

// Keep the initial handbrake bite, then let the rear wheels roll as
// sideslip builds. Never soften a stationary park, reverse or panic stop.
export function slideControl(input, t, assist, body) {
  if (
    !assist ||
    input.handbrake <= 0 ||
    input.brake > 0.05 ||
    t.airborne ||
    t.forwardSpeed < 6 ||
    body === 'moto'
  )
    return
  const slip = clamp((Math.abs(t.slipAngle || 0) - 0.1) / 0.48)
  const moving = clamp((t.forwardSpeed - 6) / 6)
  const release = moving * slip * slip * (3 - 2 * slip)
  input.handbrake *= 1 - release * (body === 'buggy' ? 0.68 : 0.55)
}

// Keep keyboard and two-button controls progressive while leaving analog
// sources alone. Full-lock turns remain available at low speeds.
export class DigitalDrive {
  reset() {
    this.steer = this.gas = this.brake = this.hold = 0
  }
  constructor() {
    this.reset()
  }
  apply(input, dt, t, assist, pace, guide = 0) {
    const accel = clamp(input.throttle)
    const v = Math.max(0, t.forwardSpeed)
    const direction = Math.sign(input.steer)
    const signChange = direction * this.steer < 0
    this.hold = !direction || signChange ? 0 : this.hold + dt
    const reduced = assist && !input.handbrake
    const speed = clamp((v - 4) / 18)
    const lock = reduced
      ? 0.62 -
        0.29 * speed +
        (0.38 - 0.18 * speed) * clamp((this.hold - 0.4) / 0.63)
      : 1
    const target = input.steer * lock
    // Release the steering lock faster when coming out of a powerslide.
    const catchSlide =
      assist && !input.handbrake && v > 6 && Math.abs(t.slipAngle || 0) > 0.24
    const centering = signChange || Math.abs(target) < Math.abs(this.steer)
    this.steer = approach(
      this.steer,
      target,
      dt * (centering ? (catchSlide ? 8.4 : 6.1) : reduced ? 1.76 : 3.3),
    )
    input.steer = clamp(
      this.steer + guide * (1 - clamp(Math.abs(this.steer) * 1.85)),
      -1,
      1,
    )
    // Proportional throttle, grade compensation and a soft downhill brake.
    // Coasting and reversing remain entirely under the driver's control.
    const brake = input.brake
    const speedError = pace / 3.6 - v
    const cruising = pace && accel > 0.035 && brake < 0.04
    const gas = cruising
      ? clamp(
          0.119 + speedError * 0.235 + Math.sin(t.pitchAngle) * 0.59,
          0,
          0.55,
        ) * accel
      : accel
    const stop =
      cruising && v > 4 ? clamp(-0.13 * speedError - 0.065, 0, 0.67) : brake
    this.brake = approach(this.brake, stop, dt * (cruising ? 1.7 : 5.4))
    this.gas = approach(
      this.gas,
      gas,
      dt * (gas > this.gas ? (cruising ? 1.55 : 3.75) : 5.5),
    )
    input.brake = this.brake
    input.throttle = this.brake > 0.04 ? 0 : this.gas
  }
}

// Bias the wheel toward the approach to the next bend. The player still
// chooses the line. Manual steering, braking to reverse or sliding takes priority.
function nudge(g, t) {
  const drop = g.karak?.run.delivery && g.karak.run.target
  if (drop && g.settings.steeringAssist && !t.airborne && t.forwardSpeed > 3) {
    const x = drop.x - g.curPos.x,
      z = drop.z - g.curPos.z,
      d = Math.hypot(x, z),
      f = g.forward
    if (d > 15 && x * f.x + z * f.z > 0.56 * d)
      return clamp(((x * f.z - z * f.x) * 0.59) / d, -0.16, 0.16)
  }
  // A small correction when buttons are released in a sprint. The
  // driver still turns the vehicle and chooses the speed and drift line.
  const trip = g.expedition?.run
  if (
    trip?.started &&
    !trip.done &&
    g.settings.steeringAssist &&
    t.forwardSpeed > 3 &&
    !t.airborne
  ) {
    const p = trip.course.point(
      trip.s + clamp(t.forwardSpeed * 0.73 + 7, 12, 34),
    )
    const x = p.x - g.curPos.x,
      z = p.z - g.curPos.z,
      d = Math.hypot(x, z),
      f = g.forward
    if (d < 4 || x * f.x + z * f.z < d * 0.45) return 0
    return clamp(((x * f.z - z * f.x) / d) * 0.63, -0.185, 0.185)
  }
  const event = g.sprint?.run
  if (
    event?.started &&
    !event.done &&
    !event.missed &&
    g.settings.steeringAssist &&
    t.forwardSpeed > 3 &&
    !t.airborne
  ) {
    const target = event.target
    const x = target.x - g.curPos.x,
      z = target.z - g.curPos.z
    const d = Math.hypot(x, z)
    const f = g.forward
    if (d < 12 || x * f.x + z * f.z < 0.53 * d) return 0
    return clamp(((x * f.z - z * f.x) / d) * 0.55, -0.127, 0.127)
  }
  const course = window.Desert.wadi
  if (!course || !g.settings.steeringAssist || t.forwardSpeed < 2 || t.airborne)
    return 0
  const route = g.karak.route,
    p = g.curPos,
    q = g.curQuat
  const target = course.point(route.s + clamp(t.forwardSpeed * 0.85 + 3, 8, 16))
  const angle =
    Math.atan2(target.x - p.x, target.z - p.z) -
    Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.x * q.x + q.y * q.y))
  if (Math.cos(angle) < 0.33) return 0
  const factor = clamp((Math.abs(route.lateral) - 0.75) / 3.7)
  return clamp(Math.sin(angle) * (0.34 + factor * 0.72), -0.45, 0.45)
}
// Called by the existing fixed physics step for the button layout only.
// Distinguish an actual held pedal from a fading brake signal or Karak's
// automatic descent braking. Keep wheel forces and the reverse speed cap.
export function pedalGear(car, input, dt, forward, contacts) {
  if (
    !input.buttonBrake ||
    input.brake <= 0.05 ||
    input.throttle > 0.01 ||
    input.handbrake ||
    !contacts ||
    forward > 0.4
  ) {
    car.stoppedTimer = car.reverseRamp = 0
    return
  }
  car.stoppedTimer += dt
  if (car.stoppedTimer >= 0.18)
    car.reverseRamp = Math.min(1, car.reverseRamp + dt / 0.2)
}

const glyph = {
  left: 'M16 5l-7 7 7 7',
  right: 'M8 5l7 7-7 7',
  fast: 'M5 16l7-6 7 6M5 10l7-6 7 6',
  go: 'M5 16l7-7 7 7',
  brake: 'M2 7v10M6 7v10M10 7v10M15 17V7h3.5a2.7 2.7 0 0 1 0 5.4H15m3 0 4 4.6',
  reverse: 'M7.5 19V5H13a3.75 3.75 0 0 1 0 7.5H7.5m5 0 5 6.5',
  drift: 'M5 13h13v5H5z M13 13l5-9',
}
// A thumb can stay on the accelerator, glide up to Slide and glide
// back down to drive out. A direct Slide press remains a handbrake.
// The powered gesture cannot accelerate a stationary or reversing car.
export function pedalTransition(previous, next) {
  if (next === 'drift' && (previous === 'go' || previous === 'carve'))
    return 'carve'
  return next
}
export function carvePedal(input, telemetry, assist) {
  if (input.brake || telemetry.forwardSpeed < 5) return
  input.throttle = 0.74
  input.handbrake = 0.58
  if (assist) input.steer *= 0.72
}

function pad(g) {
  const touch = g.input.touch
  const node = document.createElement('div')
  node.className = 'drive-pad'
  node.dir = 'ltr'
  const karak = !!g.karak
  const power = karak ? 'fast' : 'drift'
  const names = {
    left: tr('Steer left', 'يسار'),
    right: tr('Steer right', 'يمين'),
    go: tr('Drive', 'انطلق'),
    brake: tr('Brake', 'فرامل'),
    reverse: tr('Reverse', 'رجوع'),
    fast: tr('Fast', 'أسرع'),
    drift: tr('Slide', 'انزلاق'),
  }
  const buttons = {}
  const held = new Map()
  for (const k of ['left', 'right', 'brake', 'go', power]) {
    const b = document.createElement('button')
    buttons[k] = b
    b.type = 'button'
    b.className = 'pedal pedal-' + k
    b.ariaLabel = names[k]
    b.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="2.6" aria-hidden="true"><path d="' +
      glyph[k] +
      '"/></svg>' +
      (k === 'left' || k === 'right' ? '' : '<span>' + names[k] + '</span>')
    node.appendChild(b)
  }
  const brake = buttons.brake
  brake.ariaLabel = tr(
    'Brake, hold to reverse',
    'فرامل، اضغط مطولاً للرجوع للخلف',
  )
  const mark = brake.querySelector('path')
  const caption = brake.querySelector('span')
  let reversing = false
  function showReverse(on) {
    if (on === reversing) return
    reversing = on
    const key = on ? 'reverse' : 'brake'
    mark.setAttribute('d', glyph[key])
    caption.textContent = names[key]
    brake.classList.toggle('reversing', on)
  }
  // Sample the held pointers only when a finger changes pedals. The
  // simulation can poll many times between gestures. Rebuild from every
  // finger so releasing one of two on the same button keeps it pressed.
  const down = {
    left: false,
    right: false,
    brake: false,
    go: false,
    fast: false,
    drift: false,
    carve: false,
  }
  function sync() {
    for (const k in down) down[k] = false
    for (const action of held.values()) down[action] = true
    if (!down.brake) showReverse(false)
    for (const k in buttons)
      buttons[k].classList.toggle(
        'down',
        down[k] || (k === 'drift' && down.carve),
      )
  }
  function clear() {
    if (held.size) {
      held.clear()
      sync()
    }
  }
  function release(e) {
    if (held.delete(e.pointerId)) sync()
  }
  // Pedals are fixed during a gesture (resize cancels every pointer).
  // Read their positions once, before changing the pressed styles. Asking
  // the browser to hit-test on every move can force a layout of the HUD.
  const bounds = {}
  const directions = ['left', 'right']
  const pedals = ['brake', 'go', power]
  for (const [action, b] of Object.entries(buttons)) {
    const keys = directions.includes(action) ? directions : pedals
    b.onpointerdown = (e) => {
      if (e.button !== 0) return
      e.preventDefault()
      b.setPointerCapture(e.pointerId)
      if (!held.size) {
        for (const key in buttons)
          bounds[key] = buttons[key].getBoundingClientRect()
      }
      held.set(e.pointerId, action)
      sync()
    }
    b.onpointermove = (e) => {
      const current = held.get(e.pointerId)
      if (!current) return
      // Keep the last pedal in the gap so a thumb can slide across.
      for (const key of keys) {
        const r = bounds[key]
        if (
          e.clientX < r.left ||
          e.clientX >= r.right ||
          e.clientY < r.top ||
          e.clientY >= r.bottom
        )
          continue
        const next = pedalTransition(current, key)
        if (next === current) return
        held.set(e.pointerId, next)
        sync()
        return
      }
    }
    b.onpointerup = b.onlostpointercapture = b.onpointercancel = release
    b.oncontextmenu = (e) => e.preventDefault()
  }
  touch.element.appendChild(node)
  window.addEventListener('blur', clear)
  window.addEventListener('pagehide', clear)
  window.addEventListener('resize', clear)
  document.addEventListener('visibilitychange', clear)
  const poll = touch.poll.bind(touch)
  let enabled = false
  touch.poll = (input, camera, dt) => {
    if (!enabled) return poll(input, camera, dt)
    if (
      g.choosing ||
      g.photo.active ||
      g.menu.isOpen ||
      g.garage.visible ||
      !g.finish.element.hidden
    )
      clear()
    input.steer = Number(down.right) - Number(down.left)
    input.brake = Number(down.brake)
    input.throttle = !down.brake && (down.go || down.fast) ? 1 : 0
    input.handbrake = Number(down.drift || down.carve)
    if (down.carve && !down.go && !karak)
      carvePedal(input, g.vehicle.telemetry, g.settings.steeringAssist)
    return held.size > 0
  }
  const menu = g.menu
  const resetScheme = () => {
    if (touch.scheme !== 'joystick') {
      g.settings.touchScheme = 'joystick'
      touch.setScheme('joystick')
    }
  }
  if (hasPreference()) resetScheme()
  const picker = layoutPicker(() => {
    resetScheme()
    menu.sync()
  })
  const { box } = picker
  menu.element.querySelector('.pause-primary').parentElement.after(box)
  const position = menu.stickRow.parentElement
  position.querySelector('.menu-label').textContent = tr(
    'Joystick position',
    'موضع عصا التحكم',
  )
  box.after(position)
  function update() {
    enabled = useButtons() && touch.scheme === 'joystick'
    clear()
    touch.resetState()
    touch.element.classList.toggle('split-drive', enabled)
    node.hidden = !enabled
    g.karak?.readyHint()
    position.hidden = enabled || touch.scheme !== 'joystick'
    picker.sync()
  }
  const syncMenu = menu.sync.bind(menu)
  menu.sync = () => {
    syncMenu()
    update()
  }
  update()
  return {
    clear,
    get enabled() {
      return enabled
    },
    get brake() {
      return down.brake && !down.go && !down.fast && !down.drift && !down.carve
    },
    showReverse,
    get fast() {
      return down.fast
    },
  }
}
export function controls(g, mobile) {
  const split = mobile ? pad(g) : null
  const sys = g.input,
    read = sys.update.bind(sys)
  const drive = new DigitalDrive()
  let last, attempt
  sys.update = (dt) => {
    if (attempt !== g.karak?.run) {
      if (attempt) split?.clear()
      drive.reset()
      attempt = g.karak?.run
      sys.keyboard.throttle = sys.keyboard.steer = sys.keyboard.brake = 0
    }
    read(dt)
    const id = sys.activeId
    const keyboard = id === 'keyboard'
    const buttons = id === 'touch' && split?.enabled
    const digital = keyboard || buttons
    if (split) {
      const active = buttons && !g.choosing && !g.photo.active && !g.paused
      const pedal = active ? split.brake : undefined
      // A release or device change ends reverse immediately, even if a
      // steering finger stays down and the pedal filter is still decaying.
      if (
        sys.vehicle.buttonBrake !== pedal &&
        (sys.vehicle.buttonBrake || pedal)
      ) {
        g.vehicle.stoppedTimer = g.vehicle.reverseRamp = 0
      }
      sys.vehicle.buttonBrake = pedal
      split.showReverse(!!pedal && g.vehicle.reverseRamp > 0)
    }
    if (last !== id || !digital || g.choosing || g.photo.active || g.paused)
      drive.reset()
    last = id
    if (g.choosing || g.photo?.active || g.paused) return
    if (!g.karak && !g.extreme?.destroyed)
      slideControl(
        sys.vehicle,
        g.vehicle.telemetry,
        g.settings.steeringAssist,
        g.settings.vehicle?.body,
      )
    if (!digital) return
    const keys = sys.keyboard
    const fast = keyboard
      ? keys.isDown('ShiftLeft') || keys.isDown('ShiftRight')
      : split.fast
    const limit =
      g.karak && !fast
        ? g.karak.run.delivery
          ? 78
          : window.Desert.wadi
            ? 34
            : 52
        : 0
    const t = g.vehicle.telemetry
    const steer = sys.vehicle.handbrake || sys.vehicle.brake ? 0 : nudge(g, t)
    drive.apply(
      sys.vehicle,
      clamp(dt, 0, 0.1),
      t,
      g.settings.steeringAssist,
      limit,
      steer,
    )
  }
  if (g.karak) {
    g.karak.device = () =>
      sys.activeId === 'gamepad'
        ? 'analog'
        : split?.enabled
          ? 'pad'
          : mobile
            ? 'analog'
            : 'keyboard'
    g.karak.readyHint()
  }
}
