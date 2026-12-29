// The Desert Series pays for improving a discipline. Per-course ghosts,
// fastest times, daily scores and workshop purchases keep their own rules.
import {
  career,
  disciplines,
  liveries,
  stamp,
  stampCount,
  unlockAt,
} from './club.js'

const titles = {
  tour: ['Tour', 'الجولة'],
  derby: ['Derby', 'ديربي'],
  sprint: ['Gate Sprint', 'سباق البوابات'],
  expedition: ['Expeditions', 'الرحلات'],
  bash: ['Style Rush', 'تحدي المهارات'],
  roam: ['Trail Hunt', 'صيد العلامات'],
  karak: ['Karak', 'كرك'],
}
const goals = {
  tour: ['Master 12 stages', 'أتقن ١٢ مرحلة'],
  derby: ['Set a clean lap', 'سجّل لفة نظيفة'],
  sprint: ['Race through 10 gates', 'سابق عبر ١٠ بوابات'],
  expedition: ['Choose a desert route', 'اختر مساراً صحراوياً'],
  bash: ['Bank trick chains in 60 s', 'احفظ سلاسل الحركات في ٦٠ ث'],
  roam: ['Find six flags in any order', 'اجمع ستة أعلام بأي ترتيب'],
  karak: ['Go fast. Save your tea.', 'أسرع وحافظ على الكرك'],
}
export const rankName = (rank, tr) =>
  [
    tr('Finish', 'النهاية'),
    tr('Bronze', 'برونزية'),
    tr('Silver', 'فضية'),
    tr('Gold', 'ذهبية'),
  ][rank]
export function element(tag, cls, text) {
  const node = document.createElement(tag)
  if (cls) node.className = cls
  if (text != null) node.textContent = text
  if (tag === 'button') node.type = 'button'
  return node
}
export function ranks(rank, tr) {
  const row = element('span', 'series-ranks')
  row.setAttribute('role', 'img')
  row.setAttribute(
    'aria-label',
    rank ? rankName(rank, tr) : tr('No medal', 'بدون ميدالية'),
  )
  for (let i = 1; i <= 3; i++)
    row.append(element('i', i <= rank ? 'earned' : ''))
  return row
}
function nextReward(tr) {
  const count = stampCount()
  const next = unlockAt.findIndex((n) => n > count)
  if (next < 0) return tr('All liveries unlocked', 'كل الرسومات متاحة')
  return (
    liveries[next][0] +
    '   ·   ' +
    tr('Unlock at ', 'تفتح عند ') +
    unlockAt[next]
  )
}
export function standings(parent, tr, play) {
  const block = element('section', 'series-board')
  const row = element('div', 'series-header')
  const champion = stampCount() === 21
  row.append(
    element(
      'h2',
      '',
      champion
        ? tr('Desert Champion', 'بطل الصحراء')
        : tr('Desert Series', 'سلسلة الصحراء'),
    ),
    element('strong', '', stampCount() + ' / 21'),
  )
  const meter = element('div', 'series-meter')
  for (const id of disciplines) meter.append(ranks(career.stamps[id] || 0, tr))
  const note = element(
    'p',
    '',
    tr(
      'Earn medals in seven events to unlock liveries.',
      'اجمع الميداليات في سبع فعاليات لفتح الرسومات.',
    ),
  )
  const next = element('b', 'series-next', nextReward(tr))
  const list = element('div', 'series-list')
  const skin = unlockAt.findIndex((n) => n > stampCount())
  if (skin > 0) {
    const swatch = element('i')
    const [, paint, stripe] = liveries[skin]
    swatch.style.background =
      'linear-gradient(118deg,' +
      paint +
      ' 0 46%,' +
      stripe +
      ' 46% 68%,#121319 68%)'
    next.prepend(swatch)
  }
  for (const id of disciplines) {
    const b = element('button', 'series-event')
    b.dataset.event = id
    const name = element('span', 'series-name', tr(...titles[id]))
    name.append(element('small', '', tr(...goals[id])))
    b.append(name, ranks(career.stamps[id] || 0, tr))
    b.onclick = () => play(id)
    list.append(b)
  }
  block.append(row, meter, note, next, list)
  parent.prepend(block)
}
export function prize(id, rank, tr, earnings) {
  const entry = stamp(id, rank)
  let text = tr('Desert Series', 'سلسلة الصحراء') + '   ' + stampCount() + '/21'
  if (entry || earnings) {
    const credits = (entry?.credits || 0) + (earnings?.credits || 0)
    const xp = (entry?.xp || 0) + (earnings?.xp || 0)
    const paid = entry?.saved ?? earnings.saved
    text = paid
      ? '+' + credits + ' CR   /   +' + xp + ' XP'
      : tr('This session only', 'لهذه الجلسة فقط')
    if (entry?.skin > 0)
      text += '   ·   ' + liveries[entry.skin][0] + ' ' + tr('unlocked', 'متاح')
  }
  return { entry, text }
}

// Build a card only on demand. No GPU readback, persistent canvas, network
// upload or dependency on the origin of the browser/standalone copy.
function drawCourse(c, game, kind) {
  const lap = game.lap?.course
  let route
  if (lap) {
    route = Array.from({ length: 161 }, (_, i) =>
      lap.at((lap.length * i) / 160),
    )
  } else if (kind === 'roam') {
    const hunt = game.challenge.run
    route = [{ x: 0, z: 0 }, ...hunt.order.map((i) => hunt.spots[i])]
  } else
    route =
      game.expedition?.run?.course?.gates || game.sprint?.run?.course?.gates
  if (!route || route.length < 2) return
  const xs = route.map((p) => p.x),
    zs = route.map((p) => p.z)
  const left = Math.min(...xs),
    right = Math.max(...xs),
    top = Math.max(...zs),
    bottom = Math.min(...zs)
  const scale = 150 / Math.max(right - left, top - bottom, 1)
  if (!Number.isFinite(scale)) return
  c.save()
  c.translate(603, 105)
  c.scale(0.69, 0.69)
  c.beginPath()
  c.arc(0, 0, 110, 0, Math.PI * 2)
  c.fillStyle = '#16171bdd'
  c.fill()
  c.lineWidth = 2
  c.strokeStyle = '#ffffff4d'
  c.stroke()
  const local = ({ x, z }) => [
    (x - (left + right) * 0.5) * scale,
    ((bottom + top) * 0.5 - z) * scale,
  ]
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.beginPath()
  for (const p of route) c.lineTo(...local(p))
  c.lineWidth = 5
  c.strokeStyle = '#ff893c'
  c.stroke()
  for (const p of lap ? [route[0]] : route) {
    c.beginPath()
    c.arc(...local(p), p === route[0] ? 8 : 5, 0, Math.PI * 2)
    c.fillStyle = p === route[0] ? '#88ffc8' : '#ffe5be'
    c.fill()
  }
  c.restore()
}
export async function resultCard(name, score, medal, kind, tr, game) {
  const canvas = document.createElement('canvas')
  canvas.width = 720
  canvas.height = 900
  const c = canvas.getContext('2d')
  if (!c) throw Error('Canvas unavailable')
  const ar = document.documentElement.lang === 'ar'
  c.fillStyle = '#141517'
  c.fillRect(0, 0, 720, 900)
  try {
    const img = new Image()
    img.src = window.shamalAsset('/field/liwa.webp')
    await img.decode()
    const h = 520,
      scale = Math.max(720 / img.width, h / img.height)
    c.drawImage(
      img,
      (720 - img.width * scale) * 0.86,
      0,
      img.width * scale,
      img.height * scale,
    )
  } catch {}
  const sky = c.createLinearGradient(0, 0, 0, 525)
  sky.addColorStop(0, '#100a0c88')
  sky.addColorStop(0.5, '#100a0c00')
  sky.addColorStop(1, '#141517')
  c.fillStyle = sky
  c.fillRect(0, 0, 720, 526)
  const label = (text, y, font, colour = 'white', rtl = ar) => {
    c.font = font
    c.direction = rtl ? 'rtl' : 'ltr'
    c.textAlign = rtl ? 'right' : 'left'
    c.fillStyle = colour
    c.fillText(text, rtl ? 670 : 50, y, 620)
  }
  label('SHAMAL', 84, 'italic 900 58px Barlow, sans-serif', 'white', false)
  c.fillStyle = '#ff6326'
  for (let i = 0; i < 3; i++) {
    const x = 50 + i * 21
    c.beginPath()
    c.moveTo(x, 450)
    c.lineTo(x + 11, 426)
    c.lineTo(x + 26, 426)
    c.lineTo(x + 15, 450)
    c.fill()
  }
  label(
    tr(...titles[kind]).toUpperCase(),
    502,
    'bold 27px Barlow, Arial',
    '#ffb37c',
  )
  label(name.split('   /   ').at(-1), 561, 'bold 42px Barlow, Arial')
  drawCourse(c, game, kind)
  label(score, 704, 'italic 900 116px Barlow, sans-serif', '#fff2dd', false)
  label(medal, 775, 'bold 39px Barlow, Arial', '#fbc369')
  c.fillStyle = '#ff6326'
  c.fillRect(50, 811, 620, 4)
  label(
    tr('Your turn. Beat my run.', 'دورك الآن. حطّم رقمي.'),
    859,
    'bold 27px Barlow, Arial',
  )
  try {
    const file = await new Promise((ok) =>
      canvas.toBlob(ok, 'image/jpeg', 0.91),
    )
    if (!file) throw Error('Image unavailable')
    return new File([file], 'Shamal-' + kind + '.jpg', { type: 'image/jpeg' })
  } finally {
    canvas.width = canvas.height = 1
  }
}
export function finishExtras(g, tr, body, info) {
  const { id, rank, title, score, medal = rankName(rank, tr) } = info
  const { text } = prize(id, rank, tr, info.earnings)
  // Use the already-decoded cover. The 3D buffer stays at its driving
  // resolution and a full image is only produced when Share is selected.
  const lead = element('div', 'rally-lead')
  const cover = document
    .querySelector('.showcase')
    ?.style.getPropertyValue('--cover')
  if (cover) lead.style.setProperty('--art', cover)
  for (const child of body.querySelectorAll(
    '.sprint-heading,.sprint-time,.sprint-record',
  ))
    lead.append(child)
  body.prepend(lead)
  if (!g.chase.reducedMotion) body.classList.add('rally-arrive')
  const strip = element('div', 'series-strip')
  const status = element('span', '', text)
  status.dir = 'auto'
  strip.append(ranks(rank, tr), status)
  const actions = body.querySelector('.finish-actions')
  const btn = element('button', 'series-share', tr('Share', 'مشاركة'))
  strip.append(btn)
  body.insertBefore(strip, actions)
  let busy = false
  btn.onclick = async () => {
    if (busy) return
    busy = true
    const saved = btn.textContent
    btn.textContent = '…'
    try {
      const file = await resultCard(title, score, medal, id, tr, g)
      if (!strip.isConnected || g.finish.element.hidden) return
      const files = [file]
      if (navigator.share && navigator.canShare?.({ files })) {
        try {
          await navigator.share({
            files,
            title: 'Shamal',
            text: title + ' · ' + score + ' · ' + medal,
          })
          return
        } catch (e) {
          if (e.name === 'AbortError') return
        }
      }
      const url = URL.createObjectURL(file),
        link = document.createElement('a')
      link.download = file.name
      link.href = url
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 4000)
      status.textContent = tr('Card downloaded', 'تم تنزيل البطاقة')
    } catch {
      status.textContent = tr('Card unavailable', 'البطاقة غير متاحة')
    } finally {
      busy = false
      btn.textContent = saved
    }
  }
  g.input.touch.resetState?.()
  g.finish.element.setAttribute('aria-label', title)
  g.finish.element.scrollTop = 0
}
export function sessionReport(g, tr, info) {
  const finish = g.finish.element
  const body = element('section', 'finish-body rally-body')
  const heading = element('div', 'sprint-heading', info.title)
  const time = element('div', 'sprint-time')
  const main = element('strong', '', info.score)
  main.dir = 'ltr'
  const badge = element('b', '', info.medal || rankName(info.rank, tr))
  badge.dataset.medal = info.rank
  time.append(main, badge)
  const note = element('p', 'sprint-record', info.record)
  const stats = element('div', 'sprint-result')
  for (const [value, label] of info.facts) {
    const item = element('div')
    const valueNode = element('strong', '', value)
    valueNode.dir = 'ltr'
    item.append(valueNode, element('small', '', label))
    stats.append(item)
  }
  const actions = element('div', 'finish-actions')
  function add(label, fn, cls) {
    const b = element('button', cls, label)
    b.onclick = fn
    actions.append(b)
  }
  add(
    tr('Retry', 'أعد المحاولة'),
    () => g.restartRun(g.settings.duneBash),
    'lap-retry',
  )
  if (info.next) add(...info.next)
  if (g.highlights?.duration >= 0.66)
    add(tr('Replay', 'إعادة'), () => g.highlights.request(true), 'lap-watch')
  add(
    tr('Events', 'الفعاليات'),
    () => g.menu.element.querySelector('.pause-primary').children[1].click(),
    'lap-events',
  )
  body.append(heading, time, note, stats)
  if (info.graph) body.append(info.graph)
  body.append(element('p', 'sprint-next', info.tip), actions)
  finishExtras(g, tr, body, info)
  finish.classList.add('sprint-complete', 'rally-complete')
  finish.replaceChildren(body)
  finish.hidden = false
  focusReport(finish, body)
}
export function focusReport(finish, body) {
  const first = body.querySelector('.finish-actions button')
  first.focus({ preventScroll: true })
  finish.scrollTop = body.scrollTop = 0
  // A keyboard or gamepad user should see the focused action even when
  // the viewport is shorter than the report.
  if (
    !matchMedia('(any-pointer: coarse)').matches &&
    body.scrollHeight > body.clientHeight
  )
    first.scrollIntoView({ block: 'nearest' })
}
