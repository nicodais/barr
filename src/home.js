import { challengeCode, parseChallenge, highScore } from './karak-challenge.js'
import { hasTouch, layoutPicker } from './touch-layout.js'
import { wadi } from './wadi.js'
import { dailyCup } from './karak-daily.js'
import { dailyCode } from './karak-calendar.js'
import { cafes, customers, ticket, opening } from './delivery.js'
import { expeditionPicker } from './expedition-picker.js'
import { machines } from './club.js'
import { element } from './series.js'
import { style, save, tr } from './experience.js'
const clocks = [
  [
    'dawn',
    'Dawn',
    'الفجر',
    'M2 18h20M6 16a6 6 0 1 1 12 0M12 2v5m-3-3 3-3 3 3M3 9l2 2m16-2-2 2M6 21h12',
  ],
  [
    'day',
    'Midday',
    'الظهر',
    'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5',
  ],
  [
    'sunset',
    'Sunset',
    'الغروب',
    'M2 18h20M5.5 16a6.5 6.5 0 1 1 13 0M12 1v5m-3-2 3 3 3-3M3 9l2 2m16-2-2 2M6 21h12',
  ],
  [
    'dusk',
    'Dusk',
    'الشفق',
    'M2 16h20M6 16a6 6 0 0 1 12 0m-14 4h11M16 1v6m-3-3h6M6 4v4M4 6h4',
  ],
  [
    'night',
    'Night',
    'الليل',
    'M12 2a10 10 0 1 0 10 10A8 8 0 0 1 12 2ZM18 1v6m-3-3h6',
  ],
]
export function home(q) {
  const menu = window.ShamalStart
  const params = new URLSearchParams(location.search)
  const root = q.element
  root.className = 'race-options'
  root.hidden = false
  const panel = root.querySelector('.carselect-panel')
  panel.className = 'setup-grid'
  root.replaceChildren(panel)
  panel.querySelector('.mapselect-mast').remove()
  const area = element('div', 'setup-area')
  const route = panel.querySelector('.mapselect-route-label')
  const trip = element('div', 'trip-chooser')
  const cup = element('div', 'cup-summary')
  const expedition = expeditionPicker(trip, params.get('expedition'))
  area.append(route, q.cards, q.zone, q.stages, q.detail, trip, cup)
  const settings = element('div', 'setup-settings')
  panel.prepend(area, settings)
  const controls = document.createElement('div')
  controls.className = 'sun-choice'
  controls.setAttribute('role', 'group')
  controls.setAttribute('aria-label', tr('Starting light', 'إضاءة البداية'))
  const tag = document.createElement('div')
  tag.className = 'sun-title'
  tag.textContent = tr('Time of day', 'الوقت')
  const times = document.createElement('div')
  times.className = 'sun-hours'
  controls.append(tag, times)
  const bottom = panel.querySelector('.mapselect-bottom')
  settings.append(controls)
  if (hasTouch) settings.append(layoutPicker().box)
  bottom.className = 'setup-actions'
  const footer = bottom.querySelector('.mapselect-footer')
  footer.hidden = true
  bottom.replaceChildren(q.quick, footer)
  q.quick.className = 'start-drive carselect-go'
  function mark() {
    root.dataset.light = style.time
    for (const b of times.children)
      b.setAttribute('aria-pressed', String(b.dataset.value === style.time))
  }
  for (const [key, label, ar, path] of clocks) {
    const b = document.createElement('button')
    b.type = 'button'
    b.dataset.value = key
    b.innerHTML =
      '<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="' +
      path +
      '"/></svg>'
    b.append(document.createTextNode(tr(label, ar)))
    b.onclick = () => {
      save('time', key)
      mark()
    }
    b.onkeydown = (e) => {
      if (e.key === ' ' || e.key === 'Enter') e.stopPropagation()
    }
    times.append(b)
  }
  const wadiTile = document.createElement('button')
  wadiTile.type = 'button'
  wadiTile.dataset.value = 'wadi'
  wadiTile.className = 'mapselect-card wadi-tile'
  wadiTile.innerHTML = `<svg viewBox="0 0 64 32" fill="none" aria-hidden="true"><path fill="#f6b16a" d="M0 28L15 4H26L21 17 26 28ZM64 28L49 4H38L43 17 38 28Z"/><path d="M5 30L22 14M59 30L42 14M27 32L30 22H34L37 32" stroke="#231914" stroke-width="4"/><path d="M32 8V17M16 0V7M48 0V7" stroke="#fff0c5" stroke-width="2"/></svg>
    <span class="mapselect-name">${tr('Wadi Sabr', 'وادي الصبر')}</span><span class="wadi-kind">${tr('Obstacle course', 'مسار العوائق')}</span><span class="wadi-badge">${tr('Expert', 'خبير')}</span>`
  wadiTile.onclick = () => {
    if (q.picked !== 'wadi') q.desert = q.picked
    q.picked = 'wadi'
    q.sync()
  }
  q.cards.prepend(wadiTile)
  let rival = parseChallenge(params.get('challenge'))
  let daily = null,
    day = menu.daily
  const deserts = ['liwa', 'badayer', 'lahbab', 'fossilrock']
  const terrain = params.get('terrain')
  if (deserts.includes(terrain)) q.desert = terrain
  let karakTerrain = terrain
  try {
    karakTerrain ||= localStorage.getItem('shamal.karak.terrain')
  } catch {}
  if (rival && !rival.day && rival.region !== 'delivery')
    karakTerrain = rival.region
  let delivery = rival ? rival.region === 'delivery' : !terrain
  let first = 0
  const tabs = element('div', 'dispatch-tabs')
  const jobs = element('div', 'dispatch-jobs')
  const briefing = element('div', 'dispatch-brief')
  area.prepend(tabs)
  area.append(jobs, briefing)
  for (const [i, label] of [
    tr('Deliveries', 'التوصيل'),
    tr('Classic', 'التحدي الأصلي'),
  ].entries()) {
    const b = element('button', '', label)
    b.onclick = () => {
      delivery = i === 0
      q.sync()
    }
    tabs.append(b)
  }
  customers.slice(0, 3).forEach((c, i) => {
    const b = element('button', 'dispatch-job')
    const t = ticket(cafes[0], c)
    b.append(
      element('strong', '', tr(c.en, c.ar)),
      element(
        'span',
        '',
        t.metres + tr(' m · ', ' م · ') + t.due + tr('s', ' ث'),
      ),
      element('b', '', t.fee + tr(' AED', ' د.إ')),
    )
    b.onclick = () => {
      first = i
      q.sync()
    }
    jobs.append(b)
  })
  briefing.textContent = tr(
    '60s in Mleiha. Deliver at gold rings to earn time. Refill at turquoise cafés. Full cup +50% and 2 AED per second early.',
    '٦٠ ثانية في مليحة. سلّم في الحلقة الذهبية لتكسب وقتاً وتزوّد من المقهى الفيروزي. الكوب الكامل يزيد الأجر ٥٠٪ ولك درهمان لكل ثانية توفّرها.',
  )
  const challenge = document.createElement('button')
  challenge.type = 'button'
  challenge.className = 'k-challenge'
  challenge.setAttribute('aria-haspopup', 'dialog')
  q.quick.before(challenge)
  const dialog = document.createElement('dialog')
  dialog.className = 'k-invite'
  dialog.dir = document.documentElement.lang === 'ar' ? 'rtl' : 'ltr'
  dialog.setAttribute('aria-labelledby', 'k-invite-title')
  dialog.innerHTML = `<form>
    <strong id="k-invite-title">${tr('Beat a friend', 'تحدَّ صديقاً')}</strong>
    <label for="k-code">${tr('Enter the code on their Karak card to race on the same terrain.', 'أدخل رمز بطاقة الكرك لتتحدى صديقك على نفس التضاريس.')}</label>
    <input id="k-code" dir="ltr" autocomplete="off" autocapitalize="characters" maxlength="17" placeholder="W-850" required>
    <small role="alert"></small>
    <button type="submit">${tr('Set target', 'حدّد الهدف')}</button>
    <button type="button" class="k-clear">${tr('Remove target', 'إلغاء الهدف')}</button>
    <button type="button" class="k-cancel">${tr('Cancel', 'رجوع')}</button>
    </form>`
  document.body.append(dialog)
  const field = dialog.querySelector('input')
  const error = dialog.querySelector('small')
  const activate = (target) => {
    rival = target
    if (target.day) {
      day = target.day
      menu.chooseRace('daily')
      return
    }
    delivery = target.region === 'delivery'
    if (!delivery) karakTerrain = q.picked = target.region
    q.sync()
  }
  challenge.onclick = () => {
    field.value = rival
      ? rival.day
        ? dailyCode(rival.day, rival.score)
        : challengeCode(rival.region, rival.score)
      : ''
    error.textContent = ''
    dialog.querySelector('.k-clear').hidden = !rival
    dialog.showModal()
    field.focus()
    field.select()
  }
  challenge.onkeydown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') e.stopPropagation()
  }
  dialog.onkeydown = (e) => e.stopPropagation()
  dialog.onkeyup = (e) => e.stopPropagation()
  dialog.querySelector('.k-cancel').onclick = () => dialog.close()
  dialog.querySelector('.k-clear').onclick = () => {
    rival = null
    dialog.close()
    q.sync()
  }
  dialog.querySelector('form').onsubmit = (e) => {
    e.preventDefault()
    const target = parseChallenge(field.value)
    if (!target) {
      error.textContent = tr(
        'Use a terrain letter and score, e.g. W-850.',
        'أدخل حرف المنطقة والنتيجة مثل W-850',
      )
      return
    }
    dialog.close()
    activate(target)
  }

  // Keep route changes local until the driver explicitly starts. In
  // particular, backing out of Wadi or a mission must not change free drive.
  let selected, vehicle
  const sync = q.sync.bind(q)
  q.sync = () => {
    sync()
    if (!selected) return
    const dispatch = selected === 'karak' && delivery
    const special =
      selected === 'expedition' || selected === 'daily' || dispatch
    tabs.hidden = selected !== 'karak'
    jobs.hidden = briefing.hidden = !dispatch
    for (const [i, b] of [...tabs.children].entries())
      b.setAttribute('aria-pressed', String(delivery === (i === 0)))
    for (const [i, b] of [...jobs.children].entries())
      b.setAttribute('aria-pressed', String(first === i))
    trip.hidden = selected !== 'expedition'
    cup.hidden = selected !== 'daily'
    route.hidden = q.cards.hidden = special || q.tour
    wadiTile.hidden = selected !== 'karak'
    if (selected === 'karak') karakTerrain = q.picked
    if (!special && !q.tour && !q.derby && !q.karak) q.desert = q.picked
    if (q.derby) q.track = q.picked
    controls.hidden = q.tour || selected === 'daily'
    settings.hidden = controls.hidden && !hasTouch
    challenge.hidden = selected !== 'karak'
    const vs =
      rival && !rival.day && rival.region === (dispatch ? 'delivery' : q.picked)
    challenge.textContent = vs
      ? tr('Beat ', 'تجاوز ') + rival.score
      : tr('Enter code', 'أدخل الرمز')
    if (q.karak) {
      const best = highScore(dispatch ? 'delivery' : q.picked)
      route.hidden = false
      if (selected === 'daily') route.hidden = true
      route.textContent =
        (dispatch
          ? tr('First order', 'الطلب الأول')
          : tr('Choose terrain', 'اختر التضاريس')) +
        (best ? tr(' · Best ', ' · الأفضل ') + best : '')
    }
    q.quick.hidden = false
    q.quick.textContent =
      selected === 'daily'
        ? tr('Start Daily Cup', 'ابدأ كأس اليوم')
        : dispatch
          ? tr('Start deliveries', 'ابدأ التوصيل')
          : selected === 'karak'
            ? tr('Start Karak', 'ابدأ تحدي الكرك')
            : selected === 'sport' || selected === 'free'
              ? tr('Start driving', 'ابدأ القيادة')
              : tr('Start race', 'ابدأ السباق')
    mark()
  }
  function configure(id, body) {
    selected = id
    vehicle = body
    q.tour = id === 'tour'
    q.karak = id === 'karak' || id === 'daily'
    q.duneBash = id !== 'free' && id !== 'roam'
    daily = id === 'daily' ? dailyCup(cup, day, rival) : null
    q.picked =
      id === 'derby'
        ? q.track
        : daily
          ? daily.region
          : id === 'karak' &&
              (karakTerrain === 'wadi' || deserts.includes(karakTerrain))
            ? karakTerrain
            : q.desert
    if (id === 'expedition') expedition.sync()
    q.sync()
  }
  const confirm = q.confirm.bind(q)
  q.confirm = () => {
    if (
      !q.resolve ||
      !menu.active ||
      selected !== menu.race ||
      vehicle !== menu.body ||
      !Object.hasOwn(machines, vehicle) ||
      dialog.open
    )
      return
    if (daily && vehicle !== 'wagon') return
    const d = window.Desert
    d.selected = daily ? null : vehicle
    d.daily = daily
    d.challenge = ['bash', 'roam'].includes(selected) ? selected : null
    d.sprint = selected === 'sprint'
    d.expedition = selected === 'expedition' ? expedition.course() : null
    d.karakMode = q.karak
    d.delivery =
      selected === 'karak' && delivery ? { first, start: opening(first) } : null
    if (d.expedition) q.picked = expedition.region()
    d.rival = daily
      ? daily.score
      : q.karak &&
          rival?.region === (d.delivery ? 'delivery' : q.picked) &&
          !rival.day
        ? rival.score
        : null
    const course = q.karak && !d.delivery && q.picked === 'wadi'
    d.wadi = course ? (daily ? daily.startWadi(wadi) : wadi) : null
    if (selected === 'karak' && !d.delivery)
      try {
        localStorage.setItem('shamal.karak.terrain', q.picked)
      } catch {}
    if (course || d.delivery) q.picked = 'fossilrock'
    q.quickStart = true
    confirm()
  }
  // The launcher owns keyboard and gamepad navigation until confirmation.
  // Never open the legacy shortcut listener or a second vehicle selector.
  q.open = () =>
    new Promise((resolve) => {
      q.resolve = resolve
      menu.bind({
        element: root,
        configure,
        start: q.quick,
        remove: () => dialog.remove(),
      })
    })
  q.waiting = () => menu.loading()
  q.close = () => menu.close()
}
