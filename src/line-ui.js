import { bestTrail } from './best-trail.js'
import { openDriveMedal } from './club.js'
import { Line, lineBook, bankRecord, earned, targets } from './lines.js'

const isArabic = () => document.documentElement.lang === 'ar'
const unit = (key) =>
  key === 'speed'
    ? ' km/h'
    : ['air', 'carve', 'dive', 'drift', 'landings'].includes(key)
      ? ' m'
      : ''
const num = (n) => String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
const key = 'shamal.lines.show'
function setting() {
  try {
    return localStorage.getItem(key) !== 'off'
  } catch {
    return true
  }
}
export function challengeSummary(region, tr) {
  const book = lineBook(region)
  const steps = targets[region] || []
  const next = steps.find(([id, value]) => book[id] < value)
  if (!next) return tr('All four goals complete', 'اكتملت الأهداف الأربعة')
  const [id, value] = next
  return {
    air: tr('Jump ' + value + ' m', 'اقفز ' + value + ' م'),
    drift: tr('Drift ' + value + ' m', 'انزلق ' + value + ' م'),
    carve: tr(
      'Ride a side slope for ' + value + ' m',
      'اعبر منحدراً جانبياً لمسافة ' + value + ' م',
    ),
    dive: tr(
      'Descend ' + value + ' m in one dive',
      'اهبط ' + value + ' م دفعة واحدة',
    ),
    links: tr('Link ' + value + ' moves', 'اربط ' + value + ' حركات'),
    switches: tr('Drift left then right', 'انزلق يساراً ثم يميناً'),
    speed: tr('Reach ' + value + ' km/h', 'بلغ ' + value + ' كم/س'),
    points: tr(
      'Bank ' + num(value) + ' points',
      'اجمع ' + num(value) + ' نقطة',
    ),
  }[id]
}
function signal(g, e) {
  const bus = g.audio.engine
  if (!bus?.running || g.settings.muted || g.paused || e.type === 'lost') return
  const ctx = bus.ctx,
    t = ctx.currentTime
  const linked = e.type === 'move'
  if (linked && e.links < 2) return
  // A short electronic shift-light chirp for a link, a longer release when
  // the points are safe. Follow the world bus, including effects volume.
  const s = ctx.createOscillator(),
    v = ctx.createGain()
  const f = linked ? 580 + e.multiplier * 74 : e.type === 'land' ? 394 : 836
  const length = linked ? 0.087 : e.type === 'land' ? 0.073 : 0.215
  s.frequency.setValueAtTime(f * 0.8, t)
  s.frequency.exponentialRampToValueAtTime(linked ? f * 1.28 : f, t + 0.031)
  s.frequency.exponentialRampToValueAtTime(
    f * (linked ? 1.1 : 0.96),
    t + length,
  )
  v.gain.setValueAtTime(0.0001, t)
  v.gain.linearRampToValueAtTime(linked ? 0.034 : 0.057, t + 0.01)
  v.gain.exponentialRampToValueAtTime(0.0001, t + length)
  s.connect(v).connect(bus.world)
  s.onended = () => {
    s.disconnect()
    v.disconnect()
  }
  s.start(t)
  s.stop(t + length + 0.01)
}
const el = (tag, name, label) => {
  const o = document.createElement(tag)
  o.className = name
  if (label) o.textContent = label
  if (tag === 'button') o.type = 'button'
  return o
}
function write(o, value) {
  if (o.textContent !== value) o.textContent = value
}

export function skillLines(g, tr) {
  if (g.karak) return
  const names = {
    pass: tr('Close shave', 'مرور خاطف'),
    wall: tr('Wall ride', 'ركوب الجدار'),
    reverse: tr('Fakie landing', 'هبوط عكسي'),
    triple: tr('Triple threat', 'ثلاثية'),
    crest: tr('Falcon flight', 'تحليق الصقر'),
    air: tr('Jump', 'قفزة'),
    drift: tr('Drift', 'انزلاق'),
    carve: tr('Side slope', 'ميل جانبي'),
    landings: tr('Clean landing', 'هبوط دقيق'),
    speed: tr('Flat out', 'سرعة قصوى'),
    dive: tr('Dive', 'هبوط'),
    points: tr('Best score', 'أفضل نتيجة'),
    links: tr('Linked moves', 'حركات متتالية'),
    switches: tr('Switchback', 'انزلاق عكسي'),
  }
  const hud = el('div', 'line-hud')
  const banner = el('strong', 'line-lead')
  const stat = el('span', 'line-stat')
  const badge = el('b', 'line-badge')
  const bar = el('i', 'line-clock')
  const label = el('span', 'line-label')
  label.dir = isArabic() ? 'rtl' : 'ltr'
  hud.append(banner, label, stat, badge, bar)
  hud.hidden = true
  g.hud.manoeuvre.after(hud)
  const panel = el('section', 'line-panel')
  const row = el('div', 'line-title')
  const title = el('div', 'menu-label')
  const count = el('span', 'line-count')
  const toggle = el('button', 'line-toggle')
  row.append(title, count, toggle)
  const score = el('div', 'line-best')
  const brief = el(
    'p',
    'line-brief',
    tr(
      'Link different moves within 3 seconds to build up to ×4. Drive clean until the bar runs out to bank your points. Rolling or resetting breaks the chain.',
      'اربط حركات مختلفة خلال ٣ ثوانٍ لمضاعفة النقاط حتى ×٤. حافظ على توازنك حتى ينتهي الشريط لحفظ النقاط. الانقلاب أو إعادة الضبط يقطع السلسلة.',
    ),
  )
  const goals = el('div', 'line-goals')
  panel.append(row, score, goals, brief)
  const ghost = (g.bestTrail = bestTrail(g, panel, tr))
  g.menu.element.querySelector('.bests').after(panel)
  panel.hidden = true
  const region = () =>
    !g.lap &&
    !g.karak &&
    g.settings.duneBash &&
    Object.hasOwn(targets, g.settings.region)
      ? g.settings.region
      : ''
  let area,
    book,
    enabled = setting(),
    last = null,
    until = 0,
    timer = 0,
    ready = 0,
    releaseAt = 0
  let lastFlash = -10,
    bump
  const show = (kind) => {
    if (hud.dataset.phase !== kind) hud.dataset.phase = kind
    hud.hidden = false
  }
  const record = () => {
    if (region() === area && book) return book
    return lineBook(region())
  }
  function menu() {
    const r = region()
    panel.hidden = !r
    if (!r) return
    const best = record()
    title.textContent = tr('Dune Bash goals', 'أهداف التحدي')
    count.textContent = earned(r, best) + ' / 4'
    toggle.textContent = enabled
      ? tr('Score on', 'النقاط مفعّلة')
      : tr('Score off', 'النقاط متوقفة')
    toggle.setAttribute('aria-pressed', String(enabled))
    score.textContent =
      tr('Best chain  ', 'أفضل سلسلة  ') +
      (best.points ? num(best.points) : '—')
    goals.replaceChildren()
    for (const [k, goal] of targets[r]) {
      const done = best[k] >= goal
      const target = el('div', done ? 'line-done' : '')
      const amount = el(
        'b',
        '',
        done ? '✓' : num(best[k]) + ' / ' + num(goal) + unit(k),
      )
      amount.dir = 'ltr'
      const text = el('span', '', names[k])
      if (done) amount.textContent = '✓ ' + num(goal) + unit(k)
      target.append(text, amount)
      goals.append(target)
    }
    brief.hidden = goals.hidden = !enabled
  }
  const sync = g.menu.sync.bind(g.menu)
  g.menu.sync = () => {
    sync()
    menu()
  }
  toggle.onclick = () => {
    enabled = !enabled
    try {
      localStorage.setItem(key, enabled ? 'on' : 'off')
    } catch {}
    line.reset()
    ready = 2.85
    last = null
    until = 0
    menu()
  }
  function flash() {
    if (g.chase.reducedMotion || timer - lastFlash < 0.21 || !banner.animate)
      return
    lastFlash = timer
    bump?.cancel()
    bump = banner.animate(
      [{ transform: 'scale(1.12)' }, { transform: 'scale(1)' }],
      { duration: 168, easing: 'ease-out' },
    )
  }
  const notify = (e) => {
    if (!area || !enabled || g.challenge) return
    signal(g, e)
    if (e.type === 'move' || e.type === 'land') {
      flash()
      return
    }
    if (e.type === 'bank') {
      const { won, best } = bankRecord(area, book, e.result)
      openDriveMedal('sport', earned(area, book))
      last = { ...e, won, best }
      until = timer + 3.16
      if (best) ghost.save()
      g.highlights?.bank(e, best)
      flash()
    } else if (e.type === 'lost') {
      last = e
      until = timer + 1.5
    }
  }
  const line = (g.skillLine = new Line(notify))
  function refresh() {
    const r = region()
    if (r !== area) {
      area = r
      line.clear()
      line.x = NaN
      book = area ? lineBook(area) : null
      until = 0
      last = null
      ready = area ? 3.5 : 0
      releaseAt = 0
    }
  }
  function update(dt) {
    refresh()
    const active =
      enabled &&
      !g.challenge &&
      !!area &&
      !g.choosing &&
      !g.photo.active &&
      !g.garage.visible &&
      !g.menu.isOpen
    if (!active) {
      hud.hidden = true
      return
    }
    g.hud.manoeuvre.hidden = true
    timer += dt
    if (line.points) {
      ready = 0
      if (line.progress > 0.9) releaseAt = timer + 0.46
      show('live')
      write(banner, num(line.points))
      const signature = line.time < line.showUntil
      write(label, names[signature ? line.special : line.label])
      write(
        stat,
        signature || line.label === 'switches' || line.label === 'pass'
          ? ''
          : Math.floor(line.display) + unit(line.label),
      )
      write(badge, '×' + line.multiplier)
      bar.style.transform = 'scaleX(' + line.progress.toFixed(3) + ')'
      hud.classList.toggle('banking', releaseAt < timer)
    } else if (timer < until && last) {
      const lost = last.type === 'lost',
        goal = last.won?.length
      show(lost ? 'lost' : goal ? 'goal' : 'bank')
      write(banner, (lost ? '−' : '+') + num(last.points))
      write(
        label,
        lost
          ? tr('Chain lost', 'خسرت السلسلة')
          : goal
            ? tr('Goal complete', 'تحقق الهدف')
            : last.best
              ? tr('Personal best', 'رقم قياسي')
              : tr('Banked', 'تم الحفظ'),
      )
      write(stat, '')
      write(
        badge,
        lost ? '' : goal ? earned(area, book) + '/4' : '×' + last.multiplier,
      )
    } else if (ready > 0 && !g.extreme.destroyed) {
      if (document.body.classList.contains('fly-in')) {
        hud.hidden = true
        return
      }
      if (hud.dataset.phase !== 'tip') {
        show('tip')
        write(banner, earned(area, book) + '/4')
        write(label, challengeSummary(area, tr))
        write(stat, '')
        write(badge, '')
      } else hud.hidden = false
      ready -= dt
    } else hud.hidden = true
  }
  const reset = g.stats.reset.bind(g.stats),
    step = g.stats.update.bind(g.stats)
  g.stats.reset = (all = false) => {
    reset(all)
    // The lap timer starts its next lap in the same physics tick as the
    // finish. Preserve those last eight seconds until the driver advances.
    if (!g.race?.result) g.highlights?.reset()
    ghost.hide()
    line.reset(g.vehicle.telemetry.rolledOver ? 'roll' : 'reset')
    if (all) {
      until = 0
      last = null
    }
    ready = 3
    if (hud.dataset.phase === 'tip') hud.dataset.phase = ''
  }
  g.stats.update = (t, x, z, dt) => {
    step(t, x, z, dt)
    refresh()
    if (enabled && area && !g.challenge) {
      line.tick(t, x, z, dt, g.input.vehicle)
      ghost.sample(area, line)
    } else ghost.hide()
  }
  const post = g.hud.update.bind(g.hud)
  g.hud.update = (t, w, s, c, dt, ...rest) => {
    post(t, w, s, c, dt, ...rest)
    update(dt)
    g.highlights?.observe(dt)
  }
  return {
    panel,
    hud,
    menu,
    area: region,
    book: record,
    line,
    get enabled() {
      return enabled
    },
  }
}
