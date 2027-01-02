import { Quaternion, Vector3 } from 'three/webgpu'

import { towDuration } from './gameplay/damage.js'
export { towDuration }
const clamp = (x) => Math.max(0, Math.min(x, 1))
const smooth = (x) => x * x * (3 - 2 * x)

// The game owns the deadline, including pauses. Neither CSS completion
// events nor the number of frames rendered can hold the car in the garage.
export function towPanel(panel, tr) {
  panel.dir = 'auto'
  panel.setAttribute('role', 'status')
  panel.innerHTML = `
    <svg viewBox="0 0 68 48" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
      <g class="tow-rig">
        <path d="M5 34h55v-9l-7-10H40v16H5z" fill="currentColor"/>
        <path d="M44 18h7l4 6H44z" fill="#191c21" stroke="none"/>
        <path d="M9 28l4-7 5-5h9l6 7 3 1v4z" stroke="#fff1db" stroke-width="2.5"/>
        <g fill="#191c21" stroke-width="3.5">
          <circle cx="16" cy="36" r="5"/><circle cx="50" cy="36" r="5"/>
        </g>
        <path d="M43 10h5" stroke-width="4"/>
      </g>
      <g class="tow-tool">
        <path d="M21 40a4 4 0 0 1-6-6l16-15a12 12 0 0 1 16-15l-8 8 2 6 6 2 8-8a12 12 0 0 1-15 15z" fill="currentColor"/>
        <circle cx="20" cy="35" r="2" fill="#191c21" stroke="none"/>
      </g>
    </svg>
    <strong></strong><b dir="ltr"></b><small dir="auto"></small>
    <span class="tow-track" aria-hidden="true"><i></i></span>`
  const title = panel.querySelector('strong')
  const timer = panel.querySelector('b')
  const cost = panel.querySelector('small')
  const bar = panel.querySelector('i')
  let seconds = 0
  function clear() {
    if (!seconds) return
    seconds = 0
    panel.hidden = true
    document.body.classList.remove('towing')
  }
  function update(progress, g) {
    const n = Math.max(
      1,
      Math.ceil(((1 - progress) * towDuration) / 1000 - 1e-7),
    )
    bar.style.transform = 'scaleX(' + progress.toFixed(3) + ')'
    if (n === seconds) return
    const repair = n <= 3
    panel.classList.toggle('repair', repair)
    title.textContent = repair
      ? tr('Repairing vehicle', 'إصلاح المركبة')
      : tr('100% damage · Towing', 'ضرر ١٠٠٪ · سحب المركبة')
    timer.textContent = n + tr('s', ' ث')
    if (!seconds) {
      const run = g.karak?.run
      cost.textContent = run?.delivery
        ? run.cancelled
          ? tr(
              'Order lost · Earnings kept · Clock running',
              'فقدت الطلب · أرباحك محفوظة · الوقت مستمر',
            )
          : tr('Earnings kept · Clock running', 'أرباحك محفوظة · الوقت مستمر')
        : g.challenge
          ? tr('Flags kept · Clock running', 'الأعلام محفوظة · الوقت مستمر')
          : run || g.settings.duneBash
            ? tr(
                'Combo lost · Banked points kept',
                'انتهت السلسلة · نقاطك محفوظة',
              )
            : tr('Returning to safe ground', 'العودة إلى مكان آمن')
      panel.classList.toggle('still', g.chase.reducedMotion)
      document.body.classList.add('towing')
      panel.hidden = false
    }
    seconds = n
  }
  return { update, clear }
}

// Keep the disabled rigid body fixed. The recovery crew rights the visible
// body above the dune, without driving the wheels or stamping a second rut.
export function towCamera(g, ground) {
  const aim = new Vector3(),
    normal = new Vector3(),
    offset = new Vector3()
  const up = new Vector3(0, 1, 0)
  const level = new Quaternion(),
    bearing = new Quaternion()
  let floor,
    initial,
    last = -1
  return (progress) => {
    const c = g.chase.camera,
      p = g.renderPos,
      root = g.view.root
    root.visible = true
    if (g.chase.reducedMotion) return
    if (last < 0 || progress <= last) {
      initial = Math.atan2(p.x - c.position.x, p.z - c.position.z)
      floor = ground(p.x, p.z)
      normal
        .set(
          ground(p.x - 1, p.z) - ground(p.x + 1, p.z),
          2,
          ground(p.x, p.z - 1) - ground(p.x, p.z + 1),
        )
        .normalize()
      bearing.setFromAxisAngle(up, g.vehicle.lastUprightYaw ?? initial)
      level.setFromUnitVectors(up, normal).multiply(bearing)
    }
    last = progress
    const lift = smooth(clamp((progress - 0.05) / 0.29))
    const setDown = smooth(clamp((progress - 0.56) / 0.29))
    const orient = smooth(clamp((progress - 0.15) / 0.39))
    const height = g.settings.vehicle.body === 'moto' ? 0.63 : 0.92
    const rest = floor + height / Math.max(0.55, normal.y)
    const roll = 1 - Math.abs(g.renderQuat.dot(level))
    root.position.y +=
      (rest - p.y) * lift + (0.27 + roll * 0.9) * (lift - setDown)
    root.quaternion.slerp(level, orient)
    const swing = Math.sin(Math.PI * progress)
    const eased = smooth(clamp(progress * 5))
    const angle = initial + 1.06 * swing
    const radius = (c.aspect < 1 ? 10.4 : 8.6) + swing * 1.1
    offset.set(
      p.x - Math.sin(angle) * radius,
      root.position.y + 2.7 + swing * 1.65,
      p.z - Math.cos(angle) * radius,
    )
    offset.y = Math.max(offset.y, ground(offset.x, offset.z) + 1.65)
    c.position.lerp(offset, eased)
    aim.copy(g.chase.lookAt)
    offset.copy(root.position)
    offset.y += c.aspect < 1 ? 1.18 : 1.55
    c.lookAt(aim.lerp(offset, eased))
  }
}
