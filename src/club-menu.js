import { standings } from './series.js'
import { events, expeditionCourse } from './expedition.js'
import {
  weekAt,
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
  '<svg aria-hidden="true" width="23" height="20" viewBox="0 0 24 20" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m1 17 8-14 4.5 8L17 6l6 11zM6 9l3 2 3-2m2 2 2 3"/></svg>'
const labels = {
  moreeb: ['Hill climb', 'تسلق التل'],
  quarter: ['Endurance', 'تحمّل'],
  festival: ['Freestyle', 'استعراض'],
  canyon: ['Technical', 'منعطفات'],
  storm: ['Escape', 'الهروب'],
}
function current() {
  try {
    return JSON.parse(localStorage.getItem('dune.settings.v3'))?.vehicle || {}
  } catch {
    return {}
  }
}
function art(course) {
  const heights = [],
    length = course.length
  for (let i = 0; i <= 168; i++) {
    const p = course.point((length * i) / 168)
    heights.push(course.height(p.x, p.z, () => 0))
  }
  const low = Math.min(...heights),
    range = Math.max(...heights) - low
  const line = heights
    .map((v, i) => i * 3 + ',' + (99 - ((v - low) * 80) / range).toFixed(1))
    .join(' ')
  return (
    '<svg viewBox="0 0 504 112" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="dust" x2="0" y2="1"><stop stop-color="#ff934b" stop-opacity=".55"/><stop offset="1" stop-color="#ff6819" stop-opacity="0"/></linearGradient></defs><polygon fill="url(#dust)" points="0,112 ' +
    line +
    ' 504,112"/><polyline points="' +
    line +
    '" fill="none" stroke="#ffa260" stroke-width="2.4"/></svg>'
  )
}
export function clubMenu(q, tr) {
  const root = q.element,
    nav = document.createElement('div')
  nav.className = 'summit-nav'
  const open = document.createElement('button')
  open.type = 'button'
  open.className = 'summit-open'
  open.innerHTML = icon + tr('Explore', 'اكتشف')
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
  nav.append(series, open, root.querySelector('.language'))
  root.append(nav)
  const dlg = document.createElement('dialog')
  dlg.className = 'basecamp'
  dlg.dir = document.documentElement.lang === 'ar' ? 'rtl' : 'ltr'
  dlg.setAttribute(
    'aria-label',
    tr('Expeditions and workshop', 'الرحلات والورشة'),
  )
  document.body.append(dlg)
  const head = document.createElement('header')
  const content = document.createElement('div')
  const status = document.createElement('small')
  content.className = 'hub-content'
  status.className = 'hub-status'
  status.setAttribute('role', 'status')
  const pages = [
    tr('Expeditions', 'الرحلات'),
    tr('Workshop', 'الورشة'),
    tr('Series', 'السلسلة'),
  ]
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
    index = 0,
    body = current().body,
    weekly = false,
    pro = false
  if (!Object.hasOwn(machines, body)) body = 'wagon'
  const week = weekAt(),
    weeklyPick = week % events.length
  const name = (e) => tr(e.en, e.ar)
  const key = (e) => e.id + (weekly ? '-' + week : pro ? '-pro' : '')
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
    content.classList.toggle('hub-ledger', page === 2)
    tabs.forEach((tab, i) =>
      tab.setAttribute('aria-pressed', String(i === screen)),
    )
    content.replaceChildren()
    status.textContent = money()
    if (!mobile && !limited) {
      const ultra = window.Desert.ultra
      const b = button(
        ultra ? tr('Ultra on', 'فائق مفعّل') : tr('Ultra off', 'فائق متوقف'),
        () => {
          const d = window.Desert
          d.ultra = !d.ultra
          try {
            localStorage.setItem('shamal.ultra', String(+d.ultra))
          } catch {}
          show(page, true)
        },
        status,
      )
      b.setAttribute('aria-pressed', String(!!ultra))
      b.title = tr('PC graphics preset', 'إعداد الرسومات للحاسوب')
    }
    if (page === 1) workshop()
    else if (page === 2) records()
    else expeditions()
    content.scrollTop = old
  }
  function launch() {
    const e = events[index]
    const course = expeditionCourse(e.id, pro)
    course.key = key(e)
    course.weekly = weekly
    const d = window.Desert
    d.expedition = course
    q.modes.children[1].click()
    q.desert = q.picked = e.region
    q.sync()
    dlg.close()
    q.quick.click()
  }
  function expeditions() {
    const e = events[index],
      list = document.createElement('div'),
      desc = document.createElement('section')
    list.className = 'hub-trips'
    desc.className = 'hub-route'
    content.append(list, desc)
    events.forEach((event, i) => {
      const b = button(
        '',
        () => {
          index = i
          weekly = false
          expeditionsRefresh()
        },
        list,
      )
      b.innerHTML =
        '<small>0' +
        (i + 1) +
        '</small><b>' +
        name(event) +
        '</b><span>' +
        tr(...labels[event.id]) +
        '</span>'
      b.setAttribute('aria-pressed', String(!weekly && index === i))
    })
    const w = button(
      '',
      () => {
        index = weeklyPick
        weekly = true
        pro = false
        expeditionsRefresh()
      },
      list,
    )
    w.innerHTML =
      '<small>★</small><b>' +
      tr('This week', 'هذا الأسبوع') +
      '</b><span>' +
      name(events[weeklyPick]) +
      '</span>'
    w.setAttribute('aria-pressed', String(weekly))
    const c = expeditionCourse(e.id, pro)
    const win = career.times[key(e)]?.[0]?.time
    desc.innerHTML =
      '<small>' +
      tr(...labels[e.id]) +
      '   /   ' +
      e.length.toLocaleString('en') +
      ' m   ·   ' +
      e.n +
      ' ' +
      tr('gates', 'بوابات') +
      '</small><h2>' +
      name(e) +
      '</h2><p>' +
      tr(e.tip, e.hint) +
      '</p><div class="survey">' +
      art(c) +
      '</div><div class="hub-split"><span>' +
      tr('Gold', 'الذهب') +
      ' ' +
      c.gold +
      ' s</span><span>' +
      tr('Best', 'الأفضل') +
      ' ' +
      (win ? win.toFixed(2) + ' s' : '—') +
      '</span></div>'
    if (!weekly) {
      const switcher = button(
        pro
          ? tr('Pro line · tighter gates', 'محترفين · بوابات أضيق')
          : level() < 2
            ? tr(
                'Pro routes unlock at level 2',
                'مسارات المحترفين في المستوى ٢',
              )
            : tr(
                'Standard route · switch to Pro',
                'عادي · اختر مسار المحترفين',
              ),
        () => {
          pro = !pro
          show(0, true)
        },
        desc,
        'hub-option',
      )
      switcher.disabled = level() < 2
      switcher.setAttribute('aria-pressed', String(pro))
    } else {
      const badge = document.createElement('small')
      badge.textContent = tr(
        'Stock tune · New course every Monday',
        'أداء قياسي · مسار جديد كل إثنين',
      )
      desc.append(badge)
    }
    button(tr('Start run', 'ابدأ السباق') + '   →', launch, desc, 'hub-go')
    function expeditionsRefresh() {
      show(0)
      if (content.scrollWidth > content.clientWidth)
        content
          .querySelector('.hub-trips [aria-pressed=true]')
          ?.scrollIntoView({ block: 'nearest', inline: 'center' })
    }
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
    standings(content, tr, (id) => {
      if (id === 'expedition') {
        show(0)
        return
      }
      dlg.close()
      q.modes.children[
        { tour: 0, derby: 2, roam: 3, karak: 4 }[id] ?? 1
      ].click()
      if (id === 'sprint') root.querySelector('.sprint-start').click()
      else if (id === 'bash') q.playChallenge('bash')
      else if (id === 'roam') q.playChallenge('roam')
      else q.quick.click()
    })
    if (!total)
      button(
        tr('Choose an expedition', 'اختر رحلة'),
        () => show(0),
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
          show(1)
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
      show(1, true)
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
            show(1, true)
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
    button(
      tr('Select vehicle', 'اختر المركبة'),
      () => {
        window.Desert.selected = body
        try {
          const v = JSON.parse(localStorage.getItem('dune.settings.v3')) || {}
          v.vehicle = { ...v.vehicle, body }
          localStorage.setItem('dune.settings.v3', JSON.stringify(v))
        } catch {}
        show(0)
      },
      panel,
      'hub-go',
    )
  }
  open.title = tr('Explore · E or gamepad Y', 'اكتشف · E أو Y في يد التحكم')
  open.onclick = () => {
    if (dlg.open || root.inert || root.hidden) return
    show(screen)
    dlg.showModal()
    tabs[screen].focus()
  }
  let opener = open
  series.onclick = () => {
    if (dlg.open || root.inert || root.hidden) return
    screen = 2
    open.click()
    opener = series
    content.querySelector('.series-event')?.focus({ preventScroll: true })
  }
  // D-pad up/down selects a visible start option. Keep left/right for the
  // route and terrain picker. Bumpers move between modes in either direction.
  const row = root.querySelector('.mapselect-bottom')
  function choose(action, key) {
    if (!dlg.open) {
      const modal = document.querySelector('dialog[open]')
      if (modal) {
        if (action === 'back') modal.close()
        else if (action === 'confirm') {
          const focused = document.activeElement
          if (modal.contains(focused) && focused?.tagName === 'BUTTON')
            focused.click()
          else modal.querySelector('[type=submit]')?.click()
        } else if (action === 'next' || action === 'prev') {
          const all = [
            ...modal.querySelectorAll('input,button:enabled'),
          ].filter((b) => b.getClientRects().length)
          const at = all.indexOf(document.activeElement)
          all[
            (at + all.length + (action === 'next' ? 1 : -1)) % all.length
          ]?.focus()
        }
        return true
      }
      const items = [...row.querySelectorAll('button:enabled')].filter(
        (b) => b.getClientRects().length,
      )
      const at = items.indexOf(document.activeElement)
      if (key === 'lb' || key === 'rb') {
        q.cycle(key === 'rb' ? 1 : -1)
        q.modes.querySelector('[aria-pressed="true"]')?.focus()
      } else if (key === 'up' || key === 'down') {
        items[
          at < 0
            ? key === 'down'
              ? 0
              : items.length - 1
            : (at + items.length + (key === 'down' ? 1 : -1)) % items.length
        ]?.focus()
      } else if (action === 'confirm' && at >= 0) items[at].click()
      else if (action === 'series') series.click()
      else if (action === 'explore') {
        opener = open
        open.click()
      } else return false
      return true
    }
    if (action === 'series' && screen !== 2) {
      show(2)
      content.querySelector('.series-event')?.focus()
      return true
    }
    if (action === 'series' || action === 'explore' || action === 'back') {
      dlg.close()
      return true
    }
    if (action === 'quick') {
      if (screen === 0) content.querySelector('.hub-go')?.click()
      return true
    }
    const items = () =>
      Array.from(dlg.querySelectorAll('button:enabled')).filter(
        (el) => el.getClientRects().length,
      )
    const all = items(),
      at = Math.max(0, all.indexOf(document.activeElement))
    if (action === 'confirm') {
      const item = all[at]
      item?.click()
      if (dlg.open && !item?.isConnected) {
        const next = items()
        next[Math.min(at, next.length - 1)]?.focus()
      }
    } else if (action === 'next' || action === 'prev') {
      all[
        (at + all.length + (action === 'next' ? 1 : -1)) % all.length
      ]?.focus()
    }
    return true
  }
  q.explorePad = choose
  window.addEventListener(
    'keydown',
    (e) => {
      if (
        !q.resolve ||
        e.repeat ||
        e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        e.target?.tagName === 'INPUT'
      )
        return
      const action =
        e.code === 'KeyS'
          ? 'series'
          : e.code === 'KeyE'
            ? 'explore'
            : dlg.open &&
              {
                ArrowLeft: 'prev',
                ArrowUp: 'prev',
                ArrowRight: 'next',
                ArrowDown: 'next',
                KeyX: 'quick',
              }[e.code]
      if (action && choose(action)) {
        e.preventDefault()
        e.stopImmediatePropagation()
      }
    },
    true,
  )
  dlg.onkeydown = (e) => e.stopPropagation()
  dlg.onkeyup = (e) => e.stopPropagation()
  dlg.addEventListener('close', () => {
    if (q.resolve) opener.focus()
    opener = open
  })
  for (const trigger of [series, open]) {
    trigger.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') e.stopPropagation()
    }
  }
  const dest = new URLSearchParams(location.search).get('expedition')
  if (events.some((e) => e.id === dest)) {
    index = events.findIndex((e) => e.id === dest)
    queueMicrotask(() => {
      if (root.isConnected && q.resolve) open.click()
    })
  }
}
