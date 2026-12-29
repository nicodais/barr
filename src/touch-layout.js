import { tr } from './experience.js'

// Keep v0.16's saved values. The in-memory value also carries a selection
// from the home screen into a run if the browser blocks local storage.
const key = 'shamal.touch.layout'
let selection
try {
  selection = localStorage.getItem(key)
} catch {}
export const hasTouch =
  typeof matchMedia !== 'undefined' &&
  matchMedia('(pointer:coarse), (any-pointer:coarse)').matches
export const useButtons = () => selection !== '1'
export const hasPreference = () => selection === '0' || selection === '1'

export function layoutPicker(onChange) {
  const box = document.createElement('div')
  box.className = onChange ? 'view-select layout-choice' : 'home-layout'
  const label = document.createElement('div')
  label.className = 'menu-label'
  label.textContent = tr('Controls', 'التحكم')
  const row = document.createElement('div')
  row.className = 'menu-chips'
  row.setAttribute('role', 'group')
  row.setAttribute('aria-label', tr('Touch controls', 'أدوات التحكم باللمس'))
  box.append(label, row)
  const icons = [
    '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
    '<path d="M12 16l3-9M8 13H5l-2 5v2a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1v-2l-2-5h-4M4 18h16"/><circle cx="16" cy="5" r="3"/>',
  ]
  const buttons = [tr('Buttons', 'أزرار'), tr('Joystick', 'عصا التحكم')].map(
    (name, i) => {
      const b = document.createElement('button')
      b.type = 'button'
      b.dataset.layout = i ? 'joystick' : 'buttons'
      b.innerHTML =
        '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linejoin="round" stroke-linecap="round">' +
        icons[i] +
        '</svg>'
      b.append(name)
      b.onclick = () => {
        selection = String(i)
        try {
          localStorage.setItem(key, selection)
        } catch {}
        sync()
        onChange?.()
      }
      b.onkeydown = (e) => {
        // Do not let the event selector consume Enter or change terrain.
        if (['Enter', ' '].includes(e.key)) e.stopPropagation()
        if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
          e.stopPropagation()
          e.preventDefault()
          buttons[1 - i].focus()
          buttons[1 - i].click()
        }
      }
      row.append(b)
      return b
    },
  )
  function sync() {
    buttons.forEach((b, i) =>
      b.setAttribute('aria-pressed', String(useButtons() === (i === 0))),
    )
  }
  sync()
  return { box, sync }
}
