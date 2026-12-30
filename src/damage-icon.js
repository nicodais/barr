// A single inline silhouette, shared by the regular and Karak dashboards.
// Keep a numeric reading alongside it for drivers who can't distinguish hues.
export const carIcon = `<svg class="damage-icon" viewBox="0 0 36 26" fill="currentColor" aria-hidden="true" focusable="false">
<path fill-rule="evenodd" d="M11 2h14q2 0 3 2l2 6 2-2h3v4l-3 1v10q0 2-2 2h-3q-2 0-2-2v-1H11v1q0 2-2 2H6q-2 0-2-2V13l-3-1V8h3l2 2 2-6q1-2 3-2Zm0 3-2 6h18l-2-6Zm-4 9v3h5l-1-3Zm22 0h-4l-1 3h5Zm-15 0v3h8v-3Zm-3 5v1h14v-1Z"/>
</svg>`
export function damageColor(damage) {
  // Keep the mid-point amber and the ends bright against a tinted HUD.
  const t = Math.max(0, Math.min(100, damage)) / 100
  const r = Math.round(67 + 188 * Math.min(1, t * 2))
  const g = Math.round(234 - 59 * t - 115 * Math.max(0, 2 * t - 1))
  const b = Math.round(157 - 99 * Math.min(1, t * 2))
  return 'rgb(' + r + ',' + g + ',' + b + ')'
}

export function damageIcon(container, tr) {
  container.insertAdjacentHTML('afterbegin', carIcon)
  const icon = container.firstElementChild
  const name = tr('Vehicle damage', 'ضرر المركبة')
  container.setAttribute('role', 'meter')
  container.setAttribute('aria-label', name)
  container.setAttribute('aria-valuemin', '0')
  container.setAttribute('aria-valuemax', '100')
  let last = -1
  return (damage) => {
    if (last === damage) return
    last = damage
    icon.style.color = damageColor(damage)
    container.setAttribute('aria-valuenow', damage)
  }
}
