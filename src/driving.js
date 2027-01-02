import { layoutPicker, useButtons, hasPreference } from './touch-layout.js'
import { tr } from './experience.js'
import {
  DigitalDrive,
  pedalTransition,
  slideControl,
  carvePedal,
  paceLimit,
  guideSteering,
} from './gameplay/input.js'
export {
  DigitalDrive,
  pedalTransition,
  slideControl,
  carvePedal,
  pedalGear,
} from './gameplay/input.js'

const glyph = {
  left: 'M16 5l-7 7 7 7',
  right: 'M8 5l7 7-7 7',
  fast: 'M5 16l7-6 7 6M5 10l7-6 7 6',
  go: 'M5 16l7-7 7 7',
  brake: 'M2 7v10M6 7v10M10 7v10M15 17V7h3.5a2.7 2.7 0 0 1 0 5.4H15m3 0 4 4.6',
  reverse: 'M7.5 19V5H13a3.75 3.75 0 0 1 0 7.5H7.5m5 0 5 6.5',
  drift: 'M5 13h13v5H5z M13 13l5-9',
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
    const run = g.karak?.run
    const wadi = run && window.Desert.wadi
    const limit = paceLimit(!!run, run?.delivery, wadi, fast)
    const t = g.vehicle.telemetry
    const steer =
      sys.vehicle.handbrake || sys.vehicle.brake
        ? 0
        : guideSteering(
            t,
            g.settings.steeringAssist,
            g.curPos,
            g.forward,
            g.curQuat,
            run?.delivery && run.target,
            wadi,
            g.karak?.route,
            g.expedition?.run,
            g.sprint?.run,
          )
    drive.apply(
      sys.vehicle,
      Math.min(0.1, Math.max(0, dt)),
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
