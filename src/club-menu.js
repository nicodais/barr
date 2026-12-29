import { standings } from './series.js'
import { events } from './expedition.js'
import {
  career,
  level,
  machines,
  buy,
  garage,
  price,
  liveries,
  stampCount,
  unlockAt,
  persist,
} from './club.js'
import { mobile, limited } from './performance.js'

const icon =
  '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M14 4a6 6 0 0 0-3 7L3 19l2 2 8-8a6 6 0 0 0 8-6l-4 4-4-4 4-4a6 6 0 0 0-3 1Z"/></svg>'
function current() {
  try {
    return JSON.parse(localStorage.getItem('dune.settings.v3'))?.vehicle || {}
  } catch {
    return {}
  }
}
export function clubMenu(menu, tr) {
  const nav = document.createElement('nav')
  nav.className = 'start-tools'
  const open = document.createElement('button')
  open.type = 'button'
  open.className = 'summit-open'
  open.innerHTML = icon + tr('Workshop', 'الورشة')
  open.setAttribute('aria-haspopup', 'dialog')
  const series = document.createElement('button')
  series.type = 'button'
  series.className = 'series-open'
  series.setAttribute('aria-haspopup', 'dialog')
  series.setAttribute(
    'aria-label',
    tr('Desert Series', 'سلسلة الصحراء') + ' ' + stampCount() + ' / 21',
  )
  series.title = tr(
    'Desert Series · S or gamepad View',
    'سلسلة الصحراء · S أو زر العرض',
  )
  series.innerHTML =
    '<svg aria-hidden="true" viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M6 3h12v5c0 5-2 8-6 8s-6-3-6-8zM6 5H2v2c0 3 2 5 5 5M18 5h4v2c0 3-2 5-5 5M12 16v5m-5 0h10"/></svg>'
  series.append(document.createTextNode(tr('Series', 'السلسلة')))
  nav.append(series, open, menu.mast.querySelector('.language'))
  menu.mast.append(nav)
  const dlg = document.createElement('dialog')
  dlg.className = 'basecamp'
  dlg.dir = document.documentElement.lang === 'ar' ? 'rtl' : 'ltr'
  dlg.setAttribute('aria-label', tr('Workshop and Series', 'الورشة والسلسلة'))
  document.body.append(dlg)
  const head = document.createElement('header')
  const content = document.createElement('div')
  const status = document.createElement('small')
  content.className = 'hub-content'
  status.className = 'hub-status'
  status.setAttribute('role', 'status')
  const pages = [tr('Workshop', 'الورشة'), tr('Series', 'السلسلة')]
  const tabs = []
  function button(txt, fn, parent, cls) {
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = txt
    b.onclick = fn
    if (cls) b.className = cls
    parent.append(b)
    return b
  }
  pages.forEach((label, i) => tabs.push(button(label, () => show(i), head)))
  const close = button('×', () => dlg.close(), head, 'hub-close')
  close.setAttribute('aria-label', tr('Close', 'إغلاق'))
  dlg.append(head, content, status)
  let screen = 0,
    body = current().body,
    ultra = false
  try {
    ultra = localStorage.getItem('shamal.ultra') === '1'
  } catch {}
  if (!Object.hasOwn(machines, body)) body = 'wagon'
  const name = (e) => tr(e.en, e.ar)
  const money = () =>
    tr('Level ', 'المستوى ') +
    level() +
    '   ·   ' +
    career.xp +
    ' XP   /   ' +
    career.cash +
    ' CR'
  const owned = () => garage(body)
  function show(page, keep = false) {
    const old = keep ? content.scrollTop : 0
    screen = page
    content.classList.toggle('hub-ledger', page === 1)
    tabs.forEach((tab, i) =>
      tab.setAttribute('aria-pressed', String(i === screen)),
    )
    content.replaceChildren()
    status.textContent = money()
    if (!mobile && !limited) {
      const b = button(
        ultra ? tr('Ultra on', 'فائق مفعّل') : tr('Ultra off', 'فائق متوقف'),
        () => {
          ultra = !ultra
          if (window.Desert) window.Desert.ultra = ultra
          try {
            localStorage.setItem('shamal.ultra', String(+ultra))
          } catch {}
          show(page, true)
        },
        status,
      )
      b.setAttribute('aria-pressed', String(!!ultra))
      b.title = tr('PC graphics preset', 'إعداد الرسومات للحاسوب')
    }
    if (page === 0) workshop()
    else records()
    content.scrollTop = old
  }
  function enterEvent(id) {
    dlg.close()
    menu.chooseRace(id)
  }
  function records() {
    content.classList.add('hub-ledger')
    let total = 0
    const group = document.createElement('section')
    content.append(group)
    group.innerHTML =
      '<h2>' +
      tr('Expedition records', 'سجلات الرحلات') +
      '</h2><p>' +
      tr(
        'Your five quickest finishes on each expedition.',
        'أفضل خمسة أزمنة لكل فعالية على هذا الجهاز.',
      ) +
      '</p>'
    for (const [k, runs] of Object.entries(career.times).sort()) {
      if (!runs.length) continue
      const e = events.find((a) => k.split('-')[0] === a.id)
      if (!e) continue
      const title = document.createElement('h3')
      title.textContent =
        name(e) +
        (k.endsWith('pro')
          ? '   /   PRO'
          : k.includes('-')
            ? '   /   ' + tr('Week ', 'الأسبوع ') + k.split('-')[1]
            : '')
      group.append(title)
      for (const [i, r] of runs.entries()) {
        const row = document.createElement('div')
        row.className = 'hub-rank'
        row.innerHTML =
          '<span>0' +
          (i + 1) +
          '</span><b>' +
          machines[r.body] +
          '</b><strong>' +
          r.time.toFixed(2) +
          ' s</strong>'
        group.append(row)
        total++
      }
    }
    standings(content, tr, enterEvent)
    if (!total)
      button(
        tr('Choose an expedition', 'اختر رحلة'),
        () => enterEvent('expedition'),
        group,
        'hub-go',
      )
  }
  function workshop() {
    const car = owned()
    const shelf = document.createElement('div'),
      panel = document.createElement('section')
    shelf.className = 'hub-trips'
    panel.className = 'hub-kit'
    content.append(shelf, panel)
    for (const [k, label] of Object.entries(machines)) {
      const b = button(
        '',
        () => {
          body = k
          show(0)
        },
        shelf,
      )
      b.innerHTML =
        '<small>' +
        (garage(k).owned ? '✓' : '◇') +
        '</small><b>' +
        label +
        '</b><span>' +
        (garage(k).owned ? tr('Owned', 'ملكك') : price(k, 'owned') + ' CR') +
        '</span>'
      b.setAttribute('aria-pressed', String(body === k))
    }
    const buyKit = (k) => {
      if (!buy(body, k)) return
      show(0, true)
    }
    panel.innerHTML =
      '<small>' +
      tr(
        'Parts fit open driving and standard expeditions.',
        'الترقيات للقيادة المفتوحة والرحلات العادية.',
      ) +
      '</small><h2>' +
      machines[body] +
      '</h2>'
    if (!car.owned) {
      const p = document.createElement('p')
      p.textContent = tr(
        'Drive to earn credits. All loaners stay available in the garage. Own this car to upgrade it.',
        'اكسب رصيداً بالقيادة. يمكنك استعارة جميع المركبات من المرآب. امتلكها لترقيتها.',
      )
      const priceTag = price(body, 'owned')
      panel.append(p)
      button(
        tr('Buy vehicle', 'شراء المركبة') + '  ·  ' + priceTag + ' CR',
        () => buyKit('owned'),
        panel,
        'hub-go',
      ).disabled = career.cash < priceTag
      return
    }
    for (const [part, en, ar, info] of [
      ['engine', 'Engine', 'المحرك', '+6.75%'],
      ['dampers', 'Damping', 'التخميد', '+8.5%'],
      ['tyres', 'Sand grip', 'تماسك الرمال', '+5.6%'],
    ]) {
      const count = car[part],
        cost = price(body, part)
      const row = document.createElement('div')
      row.className = 'hub-part'
      row.innerHTML =
        '<b>' +
        tr(en, ar) +
        '</b><span>' +
        (count ? '▰' : '▱') +
        (count === 2 ? '▰' : '▱') +
        '</span><small>' +
        (count === 2 ? '' : info) +
        '</small>'
      const b = button(
        count === 2 ? tr('Max', 'الحد الأقصى') : cost + ' CR',
        () => buyKit(part),
        row,
      )
      b.disabled = count === 2 || cost > career.cash
      b.setAttribute(
        'aria-label',
        tr('Upgrade ', 'ترقية ') + tr(en, ar) + ' ' + b.textContent,
      )
      panel.append(row)
    }
    if (body === 'wagon' || body === 'pickup') {
      const l = document.createElement('div')
      l.className = 'hub-livery'
      l.innerHTML = '<b>' + tr('Livery', 'الرسومات') + '</b>'
      liveries.forEach(([label, a, b], i) => {
        if (stampCount() < unlockAt[i]) return
        const choice = button(
          '',
          () => {
            car.skin = i
            persist()
            show(0, true)
          },
          l,
        )
        choice.style.background =
          'linear-gradient(125deg,' + a + ' 48%,' + b + ' 48% 67%,#191c22 67%)'
        choice.setAttribute('aria-label', label)
        choice.title = label
        choice.setAttribute('aria-pressed', String(car.skin === i))
      })
      panel.append(l)
      const plate = document.createElement('label')
      plate.className = 'hub-plate'
      plate.innerHTML =
        '<b>' +
        tr('Plate', 'اللوحة') +
        '</b><input aria-label="' +
        tr('Plate number', 'رقم اللوحة') +
        '" inputmode="numeric" maxlength="5" placeholder="0457">'
      const field = plate.querySelector('input')
      field.value = car.plate
      field.oninput = () => {
        field.value = field.value.replace(/[^0-9]/g, '')
        car.plate = field.value
        persist()
      }
      panel.append(plate)
    }
    button(tr('Done', 'تم'), () => dlg.close(), panel, 'hub-go')
  }

  function present(page) {
    if (dlg.open) return
    if (menu.body) body = menu.body
    show(page)
    dlg.showModal()
    const first =
      page === 1 ? content.querySelector('.series-event') : tabs[page]
    first?.focus({ preventScroll: true })
  }
  open.title = tr('Workshop · E or gamepad Y', 'الورشة · E أو Y في يد التحكم')
  open.onclick = () => present(0)
  series.onclick = () => present(1)
  return { series, workshop: open, remove: () => dlg.remove() }
}
