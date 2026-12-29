// Share focus across keyboard, D-pad and stick. Read the actual button
// positions only on a directional press so rotation and RTL need no caches.
export function navigation(menu, club) {
  const root = menu.root
  const dialog = () => document.querySelector('dialog[open]')
  const controls = () =>
    Array.from(
      (dialog() || root).querySelectorAll('button:enabled,input'),
    ).filter((el) => el.getClientRects().length)
  function move(dir) {
    const all = controls()
    if (!all.length) return
    const from = document.activeElement
    if (!all.includes(from)) return all[0].focus()
    const horizontal = dir === 'left' || dir === 'right'
    const sign = dir === 'left' || dir === 'up' ? -1 : 1
    const rect = from.getBoundingClientRect()
    let best = Infinity,
      next
    for (const b of all) {
      const r = b.getBoundingClientRect()
      const x = (r.left + r.right - rect.left - rect.right) / 2
      const y = (r.top + r.bottom - rect.top - rect.bottom) / 2
      const along = sign * (horizontal ? x : y)
      const across = Math.abs(horizontal ? y : x)
      if (
        along < 4 ||
        (horizontal && across > Math.max(r.height, rect.height) * 0.55)
      )
        continue
      const cost = along + 2 * across
      if (cost < best) {
        best = cost
        next = b
      }
    }
    next?.focus()
  }
  function act(key) {
    const popup = dialog()
    if (key === 'back') {
      if (popup) popup.close()
      else if (root.dataset.step !== 'race')
        root.querySelector('.go-back').click()
    } else if (key === 'series' || key === 'workshop') {
      if (popup) popup.close()
      else club[key].click()
    } else if (key === 'confirm') {
      const el = document.activeElement
      if (controls().includes(el)) {
        if (el.tagName === 'INPUT') el.form?.requestSubmit()
        else el.click()
      } else controls()[0]?.focus()
    } else if (key === 'quick') {
      if (!popup && menu.active)
        root.querySelector('.start-drive:enabled')?.click()
    } else move(key)
  }
  const keys = {
    ArrowUp: 'up',
    ArrowDown: 'down',
    ArrowLeft: 'left',
    ArrowRight: 'right',
    Escape: 'back',
    KeyS: 'series',
    KeyE: 'workshop',
    KeyX: 'quick',
  }
  function keyboard(e) {
    if (e.metaKey || e.ctrlKey || e.altKey || e.target.tagName === 'INPUT')
      return
    // Allow the browser to activate focused buttons, but never carry a
    // held confirmation into the newly focused vehicle or Start button.
    if (e.key === 'Enter' || e.key === ' ') {
      if (e.repeat) e.preventDefault()
      return
    }
    const key = keys[e.code]
    if (!key) return
    e.preventDefault()
    e.stopPropagation()
    if (!e.repeat || e.code.startsWith('Arrow')) act(key)
  }
  window.addEventListener('keydown', keyboard, true)
  const bindings = [
    'confirm',
    'back',
    'quick',
    'workshop',
    'left',
    'right',
    null,
    null,
    'series',
    'confirm',
    null,
    null,
    'up',
    'down',
    'left',
    'right',
  ]
  const held = new Map()
  let frame
  function poll() {
    frame = requestAnimationFrame(poll)
    if (document.hidden) return
    for (const pad of navigator.getGamepads?.() || []) {
      if (!pad) continue
      const down = bindings.map((_, i) => !!pad.buttons[i]?.pressed)
      const [x, y] = pad.axes
      if (Math.abs(x) > 0.6) down[x < 0 ? 14 : 15] = true
      else if (Math.abs(y) > 0.6) down[y < 0 ? 12 : 13] = true
      const prev = held.get(pad.index)
      held.set(pad.index, down)
      if (!prev) continue
      const i = bindings.findIndex((k, i) => k && down[i] && !prev[i])
      if (i >= 0) {
        act(bindings[i])
        break
      }
    }
  }
  try {
    poll()
  } catch {
    cancelAnimationFrame(frame)
  }
  return () => {
    cancelAnimationFrame(frame)
    window.removeEventListener('keydown', keyboard, true)
  }
}
