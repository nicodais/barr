import { dailyMenu } from './karak-daily.js'
import { clubMenu } from './club-menu.js'
import { challengeSummary } from './line-ui.js'
import { challengeCode, parseChallenge, highScore } from './karak-challenge.js'
import { hasTouch, layoutPicker } from './touch-layout.js'
import { wadi } from './wadi.js'
import { glass } from './karak-glass.js'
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
  const root = q.element,
    panel = root.querySelector('.carselect-panel'),
    mast = panel.querySelector('.mapselect-mast')
  root.classList.add('showcase')
  root.style.setProperty(
    '--cover',
    'url("' + window.shamalAsset('/field/liwa.webp') + '")',
  )
  const logo = mast.querySelector('.carselect-title')
  const head = document.createElement('div')
  head.className = 'signature'
  head.append(mast.querySelector('.mapselect-eyebrow'), logo)
  panel.prepend(head)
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
  bottom.before(controls)
  if (hasTouch) bottom.before(layoutPicker().box)
  function mark() {
    root.dataset.light = q.tour ? 'tour' : style.time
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
  const sample = document.createElement('canvas')
  sample.width = 192
  sample.height = 208
  sample.setAttribute('aria-hidden', 'true')
  glass(sample.getContext('2d'), {
    tea: 1,
    tilt: -0.24,
    time: 1,
    wave: 0,
    splash: 0,
  })
  const hint = document.createElement('span'),
    lead = document.createElement('strong')
  lead.textContent = tr('One glass. 60 seconds.', 'كوب واحد. ٦٠ ثانية.')
  hint.append(
    lead,
    tr(
      'Drive as far as you can before the last drop spills.',
      'اقطع أطول مسافة قبل أن تنسكب آخر قطرة.',
    ),
  )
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
  const karak = document.createElement('button')
  karak.type = 'button'
  karak.textContent = tr('Karak', 'كرك')
  karak.className = 'karak-tab'
  q.modes.append(karak)
  // Use the same open terrain and tuning as Dune Bash.
  for (const button of q.modes.children)
    button.addEventListener(
      'click',
      () => {
        if (q.picked === 'wadi' && button !== karak) q.picked = q.desert
        q.karak = button === karak
      },
      true,
    )
  karak.onclick = () => {
    if (q.picked === 'wadi') return
    if (!q.derby && !q.tour) q.desert = q.picked
    if (q.derby) q.track = q.picked
    q.tour = false
    q.duneBash = true
    q.picked = q.desert
    q.sync()
  }
  let rival = null,
    sprinting = false
  const sprint = document.createElement('button')
  sprint.type = 'button'
  sprint.className = 'sprint-start'
  sprint.textContent = tr('Gate sprint', 'سباق البوابات')
  sprint.title = tr(
    'Beat the clock through ten gates',
    'سابق الزمن عبر عشر بوابات',
  )
  sprint.onkeydown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') e.stopPropagation()
  }
  sprint.onclick = () => {
    sprinting = true
    q.quick.click()
  }
  q.go.before(sprint)
  const side = document.createElement('button')
  side.type = 'button'
  side.className = 'side-event'
  side.onkeydown = sprint.onkeydown
  q.playChallenge = (id) => {
    window.Desert.challenge = id
    q.quick.click()
  }
  side.onclick = () => q.playChallenge(q.duneBash ? 'bash' : 'roam')
  sprint.before(side)
  const challenge = document.createElement('button')
  challenge.type = 'button'
  challenge.className = 'k-challenge'
  challenge.setAttribute('aria-haspopup', 'dialog')
  q.go.before(challenge)
  const dialog = document.createElement('dialog')
  dialog.className = 'k-invite'
  dialog.dir = document.documentElement.lang === 'ar' ? 'rtl' : 'ltr'
  dialog.setAttribute('aria-labelledby', 'k-invite-title')
  dialog.innerHTML = `<form>
    <strong id="k-invite-title">${tr('Beat a friend', 'تحدَّ صديقاً')}</strong>
    <label for="k-code">${tr('Enter the code on their Karak card to race on the same terrain.', 'أدخل رمز بطاقة الكرك لتتحدى صديقك على نفس التضاريس.')}</label>
    <input id="k-code" dir="ltr" autocomplete="off" autocapitalize="characters" maxlength="12" placeholder="W-850" required>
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
    if (target.region === 'wadi') wadiTile.click()
    else {
      q.picked = q.desert = target.region
      q.sync()
    }
  }
  challenge.onclick = () => {
    field.value = rival ? challengeCode(rival.region, rival.score) : ''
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
  const confirm = q.confirm.bind(q)
  q.confirm = () => {
    window.Desert.karakMode = !!q.karak
    window.Desert.sprint =
      !!sprinting && !q.karak && !q.tour && q.duneBash && !q.derby
    window.Desert.rival =
      q.karak && rival?.region === q.picked ? rival.score : null
    const course = q.karak && q.picked === 'wadi'
    window.Desert.wadi = course ? wadi : null
    if (q.karak)
      try {
        localStorage.setItem('shamal.karak.terrain', q.picked)
      } catch {}
    // Reuse the sandstone biome for lighting and handling. The active
    // heightfield is selected before the engine creates a single tile.
    if (course) q.picked = 'fossilrock'
    confirm()
  }
  const sync = q.sync.bind(q)
  q.sync = () => {
    sync()
    sprint.hidden = !q.duneBash || q.tour || q.derby || q.karak
    root.classList.toggle('offers-sprint', !sprint.hidden)
    side.hidden = !!(q.tour || q.derby || q.karak)
    root.classList.toggle('offers-hunt', !side.hidden && sprint.hidden)
    side.textContent = q.duneBash
      ? tr('Style Rush', 'مهارات')
      : tr('Trail Hunt', 'صيد العلامات')
    side.title = q.duneBash
      ? tr('60 seconds to bank tricks', 'احفظ نقاط الحركات في ٦٠ ثانية')
      : tr('Find six flags in any order', 'اجمع ستة أعلام بأي ترتيب')
    wadiTile.hidden = !q.karak
    challenge.hidden = !q.karak
    controls.hidden = q.tour
    q.quick.hidden = false
    q.go.classList.add('secondary')
    q.quick.textContent =
      q.tour || q.derby
        ? tr('Race now', 'تسابق الآن')
        : tr('Drive now', 'قد الآن')
    if (!sprint.hidden) q.quick.textContent = tr('Drive', 'انطلق')
    q.go.textContent = tr('Garage', 'المرآب')
    const action = tr('Drive', 'انطلق')
    root.querySelector('.mapselect-footer').textContent = tr(
      '↑ ↓  Mode       ← →  Destination       X  ' +
        action +
        '       Enter  Garage',
      '↑ ↓ النمط     ← → الوجهة     X انطلق     Enter المرآب',
    )
    if (!q.tour && q.duneBash && !q.derby)
      q.intro.textContent = tr(
        'Link slides and jumps for up to ×4. ' +
          challengeSummary(q.picked, tr) +
          '.',
        'اربط الانزلاقات والقفزات حتى ×٤. ' +
          challengeSummary(q.picked, tr) +
          '.',
      )
    if (!side.hidden && !q.duneBash)
      q.intro.textContent = tr(
        'Roam at your own pace or hunt six hidden flags in any order.',
        'تجول بحرية أو اجمع الأعلام الستة المخفية بأي ترتيب.',
      )
    if (q.karak) {
      root.dataset.mode = 'karak'
      for (const b of q.modes.children)
        b.setAttribute('aria-pressed', String(b === karak))
      q.quick.textContent = tr('Start Karak', 'ابدأ تحدي الكرك')
      const vs = rival?.region === q.picked
      challenge.textContent = vs
        ? challengeCode(q.picked, rival.score)
        : tr('Enter code', 'أدخل الرمز')
      challenge.classList.toggle('has-target', vs)
      lead.textContent = vs
        ? tr(
            'Beat ' + rival.score + ' points',
            'تجاوز ' + rival.score + ' نقطة',
          )
        : tr('Karak Rush  /  60s', 'سباق الكرك  /  ٦٠ ث')
      hint.lastChild.textContent = tr(
        'Hold 4× at the limit. Slow down to save the bonus.',
        'ضاعف النقاط ٤ مرات عند الحد. خفّف لتحتفظ بالمكافأة.',
      )
      q.intro.replaceChildren(sample, hint)
      const label = root.querySelector('.mapselect-route-label')
      const best = highScore(q.picked)
      const extended = document.createElement('span'),
        compact = document.createElement('span')
      extended.textContent = tr('Choose terrain', 'اختر التضاريس')
      compact.textContent = tr('Karak  /  60 seconds', 'كرك  /  ٦٠ ثانية')
      label.replaceChildren(
        extended,
        compact,
        best > 0
          ? tr('   ·   Best ' + best + ' pts', '   ·   أفضل نتيجة ' + best)
          : '',
      )
    }
    mark()
  }
  dailyMenu(q, karak, wadiTile, challenge, activate, () => rival)
  clubMenu(q, tr)
  const params = new URLSearchParams(location.search)
  if (params.get('mode') === 'bash' || params.get('mode') === 'roam') {
    q.modes.children[params.get('mode') === 'bash' ? 1 : 3].click()
    const id = params.get('terrain')
    if (['liwa', 'badayer', 'lahbab', 'fossilrock'].includes(id)) q.picked = id
  } else if (params.get('mode') === 'karak') karak.click()
  else {
    try {
      if (localStorage.getItem('shamal.options.mode') === 'karak') karak.click()
    } catch {}
  }
  if (q.karak) {
    const target = parseChallenge(params.get('challenge'))
    let terrain = params.get('terrain')
    if (!terrain)
      try {
        terrain = localStorage.getItem('shamal.karak.terrain')
      } catch {}
    if (target) activate(target)
    else if (terrain === 'wadi') wadiTile.click()
    else if (['liwa', 'badayer', 'lahbab', 'fossilrock'].includes(terrain))
      q.picked = terrain
  }
  q.sync()
  const loading = document.createElement('div')
  loading.className = 'launch'
  loading.setAttribute('role', 'status')
  root.append(loading)
  const wait = q.waiting.bind(q)
  q.waiting = (s) => {
    wait(s)
    const location = q.tour
      ? q.stages.children[q.route].querySelector('b').textContent
      : q.cards.querySelector('.is-active .mapselect-name').textContent
    loading.textContent = tr('Loading', 'جار التحميل') + '   /   ' + location
    root.classList.add('preparing')
  }
}
