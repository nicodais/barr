import {
  passport,
  savePassport,
  shelf as trophyShelf,
  mastery,
  finishes,
  challenges,
} from './passport.js'
import { standings } from './series.js'
import {
  career,
  level,
  machines,
  buy,
  garage,
  price,
  liveries,
  stampCount,
  paintProgress,
  medalTotal,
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
    tr('Desert Series', 'سلسلة الصحراء') +
      ' ' +
      stampCount() +
      ' / ' +
      medalTotal,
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
    body = passport.favorite || current().body,
    ultra = false
  try {
    ultra = localStorage.getItem('shamal.ultra') === '1'
  } catch {}
  if (!Object.hasOwn(machines, body)) body = 'wagon'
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
    else
      standings(content, tr, (id) => {
        dlg.close()
        menu.chooseRace(id)
      })
    if (page === 1) trophyShelf(content, tr)
    content.scrollTop = old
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
        'Upgrades apply in Free Roam and Dune Bash.',
        'تعمل الترقيات في التجوال الحر والتطعيس.',
      ) +
      '</small><h2>' +
      machines[body] +
      '</h2>'
    const profile = document.createElement('div')
    profile.className = 'garage-profile'
    const photo = document.createElement('img')
    photo.src = window.shamalAsset('/field/ride-' + body + '.webp')
    photo.alt = machines[body]
    profile.append(photo)
    const favourite = button(
      passport.favorite === body
        ? tr('★ Favourite', '★ المفضلة')
        : tr('☆ Set favourite', '☆ اجعلها المفضلة'),
      () => {
        passport.favorite = body
        savePassport()
        for (const b of document.querySelectorAll('.ride-choice'))
          b.classList.toggle('favourite-car', b.dataset.vehicle === body)
        show(0, true)
      },
      profile,
    )
    favourite.setAttribute('aria-pressed', String(passport.favorite === body))
    const n = mastery(body)
    const progress = document.createElement('details')
    const heading = document.createElement('summary')
    heading.textContent =
      tr('Mastery ', 'الإتقان ') + n + ' / 3 · 50 XP + 70 CR'
    progress.append(heading)
    for (const [id, en, ar] of challenges) {
      const item = document.createElement('div')
      item.textContent = (passport.won[body + id] ? '✓ ' : '○ ') + tr(en, ar)
      progress.append(item)
    }
    profile.append(progress)
    panel.append(profile)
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
        if (paintProgress() < unlockAt[i]) return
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
    if (body !== 'moto') {
      const styles = document.createElement('div')
      styles.className = 'rim-choice'
      const label = document.createElement('span')
      label.textContent = tr(
        'Rims · Unlock with mastery',
        'الجنوط · تُفتح بالإتقان',
      )
      styles.append(label)
      for (const [i, title] of [
        tr('Stock', 'أصلي'),
        tr('Steel', 'فولاذ'),
        tr('Alloy', 'ألمنيوم'),
        tr('Beadlock', 'قفل'),
      ].entries()) {
        const b = button(
          title + (n < i ? ' · ' + i + '/3' : ''),
          () => {
            passport.rim[body] = finishes[i]
            savePassport()
            show(0, true)
          },
          styles,
        )
        b.disabled = n < i
        b.setAttribute(
          'aria-pressed',
          String((passport.rim[body] || 'stock') === finishes[i]),
        )
      }
      panel.append(styles)
      const plate = panel.querySelector('.hub-plate input')
      if (plate) {
        const presets = document.createElement('div')
        presets.className = 'rim-choice'
        const label = document.createElement('span')
        label.textContent = tr('Heritage plates', 'لوحات تراثية')
        presets.append(label)
        for (const [i, number] of ['1971', '007', '00001'].entries()) {
          const b = button(
            number,
            () => {
              plate.value = number
              plate.oninput()
            },
            presets,
          )
          b.disabled = n <= i
        }
        panel.append(presets)
      }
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
