import { challengeCode, activeChallenge, highScore } from './karak-challenge.js'
import { hasTouch, layoutPicker } from './touch-layout.js'
import { wadi } from './wadi.js'
import { modeIds } from './modes.js'
import { shiftBoard, ticket } from './delivery.js'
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
  area.append(route, q.cards)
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
    if (!q.karak) return
    q.picked = 'wadi'
    q.sync()
  }
  q.cards.prepend(wadiTile)
  let rival = activeChallenge(params.get('challenge'))
  const deserts = ['liwa', 'badayer', 'lahbab', 'fossilrock']
  const terrain = params.get('terrain')
  if (deserts.includes(terrain)) q.desert = terrain
  if (!deserts.includes(q.desert)) q.desert = 'liwa'
  let karakTerrain = terrain
  try {
    karakTerrain ||= localStorage.getItem('shamal.karak.terrain')
  } catch {}
  if (rival && rival.region !== 'delivery') karakTerrain = rival.region
  let delivery = rival
    ? rival.region === 'delivery'
    : !(terrain === 'wadi' || deserts.includes(terrain))
  let board = shiftBoard(rival)
  const tabs = element('div', 'dispatch-tabs')
  const jobs = element('div', 'dispatch-jobs')
  const briefing = element('div', 'dispatch-brief')
  area.prepend(tabs)
  area.append(jobs, briefing)
  for (const [i, label] of [
    tr('Deliveries', 'التوصيل'),
    tr('Daily', 'يومي'),
    tr('Classic', 'التحدي الأصلي'),
  ].entries()) {
    const b = element('button', '', label)
    b.onclick = () => {
      delivery = i !== 2
      if (i === 1 || board.daily) {
        rival = null
        board = shiftBoard(null, i === 1)
        populate()
      }
      q.sync()
    }
    tabs.append(b)
  }
  function populate() {
    jobs.replaceChildren()
    jobs.classList.toggle('locked', !!board.fixed)
    board.offers.forEach((c, index) => {
      const b = element('button', 'dispatch-job')
      const t = ticket(board.shop, c)
      b.append(
        element('strong', '', tr(c.en, c.ar)),
        element(
          'small',
          '',
          board.fixed
            ? board.daily
              ? tr('Today · Sunset', 'اليوم · الغروب')
              : tr('Shared route', 'مسار مشترك')
            : index === 0
              ? tr('Shortest', 'الأقرب')
              : index === 2
                ? tr('Long haul', 'مسافة طويلة')
                : tr('Cross-country', 'عبر الصحراء'),
        ),
        element(
          'span',
          '',
          t.metres + tr(' m · ', ' م · ') + t.due + tr('s', ' ث'),
        ),
        element('b', '', t.fee + tr(' AED', ' د.إ')),
      )
      b.onclick = () => {
        board.first = c
        q.sync()
      }
      jobs.append(b)
    })
  }
  populate()
  briefing.textContent = tr(
    'Deliver at gold, refill at the marked café. Longer drives give more time. Arrive on time to keep your streak. Full cup +50%.',
    'سلّم عند الحلقة الذهبية وتزوّد من المقهى المحدّد. لك وقت أطول للمسافات البعيدة. حافظ على سلسلة النجاح بالوصول في الموعد. الكوب الكامل يزيد الأجر ٥٠٪.',
  )
  const shuffle = element('button', 'shuffle-hunt')
  shuffle.type = 'button'
  let variant = 0
  settings.append(shuffle)
  shuffle.onclick = () => {
    variant = variant ? 0 : 1 + Math.floor(Math.random() * 8)
    q.sync()
  }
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
    <label for="k-code">${tr('Enter the code on their Karak card to try the same route.', 'أدخل رمز بطاقة الكرك لتجربة المسار نفسه.')}</label>
    <input id="k-code" dir="ltr" autocomplete="off" autocapitalize="characters" maxlength="118" placeholder="W-850" required>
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
    board = shiftBoard(rival)
    populate()
    delivery = target.region === 'delivery'
    if (!delivery) karakTerrain = q.picked = target.region
    q.sync()
  }
  challenge.onclick = () => {
    field.value = rival ? challengeCode(rival.region, rival.score, rival) : ''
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
    board = shiftBoard()
    populate()
    dialog.close()
    q.sync()
  }
  dialog.querySelector('form').onsubmit = (e) => {
    e.preventDefault()
    const target = activeChallenge(field.value)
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
  // particular, backing out of Wadi must not change free drive.
  let selected, vehicle
  const sync = q.sync.bind(q)
  q.sync = () => {
    sync()
    if (!selected) return
    const dispatch = selected === 'karak' && delivery
    tabs.hidden = selected !== 'karak'
    shuffle.hidden = selected !== 'roam'
    shuffle.setAttribute('aria-pressed', String(!!variant))
    shuffle.textContent = variant
      ? tr('Wild trail ', 'مسار بري ') +
        variant +
        tr(' · Gold flag −5 s', ' · علم ذهبي −٥ ث')
      : tr('Shuffle flags + gold bonus', 'غيّر المسار وأضف علماً ذهبياً')
    jobs.hidden = briefing.hidden = !dispatch
    const today = tabs.children[1]
    today.disabled = vehicle !== 'wagon'
    today.textContent =
      vehicle === 'wagon'
        ? tr('Daily', 'يومي')
        : tr('Daily · Wagon', 'يومي · واجن')
    if (board.daily && vehicle !== 'wagon') {
      board = shiftBoard()
      populate()
    }
    for (const [i, b] of [...tabs.children].entries())
      b.setAttribute(
        'aria-pressed',
        String(i === (!delivery ? 2 : board.daily ? 1 : 0)),
      )
    controls.hidden = dispatch && board.daily
    for (const [i, b] of [...jobs.children].entries())
      b.setAttribute('aria-pressed', String(board.first === board.offers[i]))
    route.hidden = false
    q.cards.hidden = dispatch
    wadiTile.hidden = !q.karak
    if (q.karak) karakTerrain = q.picked
    else q.desert = q.picked
    challenge.hidden = selected !== 'karak'
    const vs = rival && rival.region === (dispatch ? 'delivery' : q.picked)
    challenge.textContent = vs
      ? tr('Beat ', 'تجاوز ') + rival.score
      : tr('Enter code', 'أدخل الرمز')
    if (q.karak) {
      const best = highScore(
        dispatch ? 'delivery' : q.picked,
        dispatch ? board : null,
      )
      route.textContent =
        (dispatch
          ? board.daily
            ? tr('Today’s route', 'مسار اليوم')
            : tr('First order', 'الطلب الأول')
          : tr('Choose terrain', 'اختر التضاريس')) +
        (best ? tr(' · Best ', ' · الأفضل ') + best : '')
    } else {
      route.textContent = tr('Desert · 3.6 × 3.6 km', 'الصحراء · ٣٫٦ × ٣٫٦ كم')
    }
    q.quick.hidden = false
    q.quick.textContent = dispatch
      ? tr('Start deliveries', 'ابدأ التوصيل')
      : q.karak
        ? tr('Start Karak', 'ابدأ تحدي الكرك')
        : selected === 'roam'
          ? tr('Start hunt', 'ابدأ البحث')
          : tr('Start driving', 'ابدأ القيادة')
    mark()
  }
  function configure(id, body) {
    selected = id
    vehicle = body
    q.karak = id === 'karak'
    q.duneBash = id === 'sport' || q.karak
    q.picked =
      q.karak && (karakTerrain === 'wadi' || deserts.includes(karakTerrain))
        ? karakTerrain
        : q.desert
    q.sync()
  }
  const confirm = q.confirm.bind(q)
  q.confirm = () => {
    if (
      !q.resolve ||
      !menu.active ||
      !modeIds.includes(selected) ||
      selected !== menu.race ||
      vehicle !== menu.body ||
      !Object.hasOwn(machines, vehicle) ||
      dialog.open
    )
      return
    if (!deserts.includes(q.picked) && !(q.karak && q.picked === 'wadi')) return
    const d = window.Desert
    d.selected = vehicle
    d.challenge = selected === 'roam' ? 'roam' : null
    d.huntVariant = d.challenge ? variant : 0
    d.karakMode = q.karak
    d.delivery = q.karak && delivery ? board : null
    if (d.delivery?.daily) style.time = 'sunset'
    d.rival =
      q.karak && rival?.region === (d.delivery ? 'delivery' : q.picked)
        ? rival.score
        : null
    const course = q.karak && !d.delivery && q.picked === 'wadi'
    d.wadi = course ? wadi : null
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
