import { events, expeditionCourse } from './expedition.js'
import { career, level, weekAt } from './club.js'
import { tr } from './experience.js'
import { element } from './series.js'

export function expeditionPicker(container, requested) {
  const week = weekAt()
  let index = Math.max(
    0,
    events.findIndex((e) => e.id === requested),
  )
  let pro = false,
    weekly = false
  const options = element('div', 'trip-options')
  const details = element('div', 'trip-details')
  const toggle = element('button', 'trip-pro')
  container.append(options, details, toggle)
  events.concat([null]).forEach((event, i) => {
    const b = element(
      'button',
      '',
      event ? tr(event.en, event.ar) : tr('This week', 'هذا الأسبوع'),
    )
    b.onclick = () => {
      weekly = !event
      index = weekly ? week % events.length : i
      if (weekly) pro = false
      sync()
    }
    options.append(b)
  })
  toggle.onclick = () => {
    pro = !pro
    sync()
  }
  function course() {
    const e = events[index]
    const c = expeditionCourse(e.id, pro)
    c.key = e.id + (weekly ? '-' + week : pro ? '-pro' : '')
    c.weekly = weekly
    return c
  }
  function sync() {
    const e = events[index],
      c = course()
    const time = career.times[c.key]?.[0]?.time
    for (const [i, b] of [...options.children].entries())
      b.setAttribute(
        'aria-pressed',
        String(i === (weekly ? events.length : index)),
      )
    details.textContent =
      (weekly ? tr(e.en, e.ar) + ' · ' : '') +
      e.length +
      ' m · ' +
      e.n +
      tr(' gates · Gold ', ' بوابات · ذهبية ') +
      c.gold +
      ' s' +
      (time ? tr(' · Best ', ' · الأفضل ') + time.toFixed(2) + ' s' : '')
    details.append(element('span', '', tr(e.tip, e.hint)))
    toggle.hidden = weekly
    toggle.disabled = level() < 2
    toggle.setAttribute('aria-pressed', String(pro))
    toggle.textContent = toggle.disabled
      ? tr('Pro routes unlock at level 2', 'مسارات المحترفين في المستوى ٢')
      : pro
        ? tr('Pro · Switch to standard', 'محترفين · اختر العادي')
        : tr('Standard · Switch to Pro', 'عادي · اختر المحترفين')
  }
  return { sync, course, region: () => events[index].region }
}
