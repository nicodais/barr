import {
  dailyRoute,
  dailyRecord,
  dailyCode,
  dailyVehicle,
  localDate,
} from './karak-calendar.js'
import { places, style, tr } from './experience.js'
import { spacing } from './wadi.js'

const dateLabel = (d) => d.slice(6, 8) + ' / ' + d.slice(4, 6)

export function dailyMenu(q, karak, wadiTile, challenge, activate, getRival) {
  const daily = document.createElement('button')
  daily.className = 'k-today'
  daily.type = 'button'
  daily.setAttribute('aria-haspopup', 'dialog')
  daily.innerHTML = `<svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4m8-4v4M3 10h18m-12 5 2 2 4-4"/></svg><b>${tr('Daily cup', 'كأس اليوم')}</b><small></small>`
  wadiTile.after(daily)
  const label = daily.querySelector('small')
  const dialog = document.createElement('dialog')
  dialog.className = 'k-invite k-daily'
  dialog.dir = document.documentElement.lang === 'ar' ? 'rtl' : 'ltr'
  dialog.setAttribute('aria-labelledby', 'k-daily-title')
  dialog.innerHTML = `<form method="dialog"><header><span>${tr('Daily cup', 'كأس اليوم')}</span><time dir="ltr"></time></header><strong id="k-daily-title"></strong><div class="k-setup"></div><div class="k-form"></div><div class="k-tally"></div><button type="submit">${tr('Start daily cup', 'انطلق في كأس اليوم')}</button><button type="button">${tr('Back', 'رجوع')}</button></form>`
  document.body.append(dialog)
  const field = document.querySelector('.k-invite #k-code')
  if (field) field.maxLength = 17
  const opening = challenge.onclick
  challenge.onclick = () => {
    opening()
    const rival = getRival()
    if (field && rival?.day) {
      field.value = dailyCode(rival.day, rival.score)
      field.select()
    }
  }
  const stop = (e) => e.stopPropagation()
  dialog.onkeydown = dialog.onkeyup = stop
  daily.onkeydown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') e.stopPropagation()
  }
  let route = null,
    target = null
  const rivalDay = () => {
    const r = getRival()
    return q.karak && r?.day && r.region === q.picked ? r : null
  }
  function open(day, rival = null) {
    if (dialog.open) return
    route = dailyRoute(day)
    if (!route) return
    target = rival
    const { region, light, start } = route
    const record = dailyRecord(day)
    const desert =
      region === 'wadi' ? tr('Wadi Sabr', 'وادي الصبر') : tr(...places[region])
    const sun = {
      sunset: tr('Sunset', 'الغروب'),
      dawn: tr('Dawn', 'الفجر'),
      day: tr('Midday', 'الظهر'),
    }
    const gate =
      region === 'wadi' ? tr(' · Gate ', ' · بوابة ') + (start + 1) : ''
    dialog.querySelector('time').textContent =
      dateLabel(day) + ' / ' + day.slice(0, 4)
    dialog.querySelector('strong').textContent = desert + gate
    dialog.querySelector('.k-setup').textContent =
      sun[light] +
      '  ·  ' +
      tr('Stock wagon  ·  22 PSI', 'واجن قياسي  ·  ٢٢ رطلاً')
    dialog.querySelector('.k-form').textContent = tr(
      'One minute. Same car and terrain for every driver. A new course opens at midnight in Dubai.',
      'دقيقة واحدة بنفس السيارة والتضاريس لكل السائقين. يتغيّر المسار في منتصف الليل بتوقيت دبي.',
    )
    dialog.querySelector('.k-tally').textContent = rival
      ? tr('Beat ' + rival.score + ' pts', 'تجاوز ' + rival.score + ' نقطة')
      : record.runs
        ? tr(
            'Your best  ' + record.best + ' pts   ·   Attempts  ' + record.runs,
            'أفضل نتيجة  ' +
              record.best +
              ' نقطة   ·   محاولات  ' +
              record.runs,
          )
        : tr('Set your first score', 'سجّل أول نتيجة لك')
    dialog.showModal()
  }
  // The controller cycles through all visible card buttons. Let a second
  // press continue past this action tile without stranding it between maps.
  daily.onclick = () => {
    if (!dialog.open) return open(localDate())
    dialog.close()
    const next = q.picked === 'wadi' ? daily.nextElementSibling : wadiTile
    next?.click()
  }
  q.cards.addEventListener(
    'click',
    (e) => {
      if (dialog.open && !daily.contains(e.target)) dialog.close()
    },
    true,
  )
  const cycle = q.cycle.bind(q)
  q.cycle = (delta) => (dialog.open ? dialog.close() : cycle(delta))
  dialog.querySelector('[type=button]').onclick = () => dialog.close()
  dialog.onclose = () => {
    route = target = null
  }
  let launch = null
  dialog.querySelector('form').onsubmit = (e) => {
    e.preventDefault()
    const spec = route
    if (!spec) return
    launch = { ...spec, score: target?.score ?? null }
    dialog.close()
    if (!q.karak) karak.click()
    activate({ region: spec.region, score: target?.score ?? 0, day: spec.day })
    q.quick.click()
  }
  q.go.addEventListener(
    'click',
    (e) => {
      const rival = rivalDay()
      if (!rival) return
      e.preventDefault()
      e.stopImmediatePropagation()
      open(rival.day, rival)
    },
    true,
  )
  const sync = q.sync.bind(q)
  q.sync = () => {
    sync()
    daily.hidden = !q.karak
    daily.removeAttribute('aria-pressed')
    if (!q.karak) return
    const d = localDate(),
      today = dailyRoute(d)
    const record = dailyRecord(d)
    label.textContent = record.runs
      ? tr('Best ', 'الأفضل ') + record.best
      : today.region === 'wadi'
        ? tr('Wadi Sabr', 'وادي الصبر')
        : tr(...places[today.region])
    const r = rivalDay()
    if (r) {
      challenge.textContent = tr('Beat ', 'تجاوز ') + r.score
      q.quick.textContent = tr('Daily cup', 'كأس اليوم')
      q.go.textContent = tr('Rules', 'القواعد')
      const title = q.intro.querySelector('strong')
      if (title)
        title.textContent =
          tr('Daily cup · ', 'كأس اليوم · ') + dateLabel(r.day)
    }
  }
  const confirm = q.confirm.bind(q)
  q.confirm = () => {
    if (dialog.open) {
      dialog.querySelector('form').requestSubmit()
      return
    }
    const r = rivalDay()
    const d = launch ?? (r ? { ...dailyRoute(r.day), score: r.score } : null)
    window.Desert.daily = null
    if (d && q.karak && d.region === q.picked) {
      q.quickStart = true
      window.Desert.daily = {
        ...d,
        setup(settings) {
          dailyVehicle(settings)
          style.time = d.light
        },
      }
    }
    confirm()
    // The base menu sets the terrain before its launch promise resolves.
    // Keep physical gate numbering, collision and visual geometry identical.
    if (window.Desert.daily) {
      window.Desert.rival = d.score
      const wadi = window.Desert.wadi
      if (wadi)
        window.Desert.wadi = { ...wadi, start: wadi.place(d.start * spacing) }
    }
  }
  const requested = new URLSearchParams(location.search).get('daily')
  if (requested && (requested === 'today' || dailyRoute(requested))) {
    queueMicrotask(() => {
      if (!q.karak) karak.click()
      open(requested === 'today' ? localDate() : requested)
    })
  }
}
