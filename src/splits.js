import { element } from './series.js'
import { timeText } from './sprint.js'

// Both arrays contain cumulative times including the finish, in seconds.
// Compare individual legs. A slow start must not colour a faster second leg red.
export function sectors(times, previous = []) {
  const compare =
    times.length === previous?.length &&
    previous.every((v, i, a) => Number.isFinite(v) && v > (a[i - 1] || 0))
  return times.map((end, i) => {
    const time = end - (times[i - 1] || 0)
    return {
      time,
      delta: compare ? time - (previous[i] - (previous[i - 1] || 0)) : null,
    }
  })
}
export const signed = (v) =>
  (v < -0.005 ? '−' : v > 0.005 ? '+' : '') + Math.abs(v).toFixed(2) + ' s'
export function splitsPanel(
  times,
  reference,
  tr,
  { top = [], hunt = false } = {},
) {
  if (!times?.length || !times.every(Number.isFinite)) return null
  const parts = sectors(times, reference)
  const bars = element('span', 'circuit-bars')
  const detail = element('div', 'rally-details')
  detail.hidden = true
  const table = element('table')
  const header = element('tr')
  const key = hunt ? tr('Flag', 'العلم') : tr('Gate', 'البوابة')
  const compared = parts[0].delta !== null
  for (const text of [
    key,
    tr('Sector', 'المقطع'),
    tr('Total', 'المجموع'),
    tr('vs best', 'مقابل الأفضل'),
  ]) {
    const th = element('th', '', text)
    th.scope = 'col'
    header.append(th)
  }
  table.append(header)
  const abs = parts.map((p) => (compared ? Math.abs(p.delta) : p.time))
  const max = Math.max(0.01, ...abs)
  const min = compared ? 0 : Math.min(...abs) * 0.92
  for (const [i, part] of parts.entries()) {
    const state =
      part.delta == null
        ? 'first'
        : part.delta < -0.005
          ? 'faster'
          : part.delta > 0.005
            ? 'slower'
            : 'even'
    const bar = element('span', state)
    const mark = element('i')
    mark.style.height =
      Math.round(100 * Math.max(0.12, (abs[i] - min) / (max - min))) + '%'
    bar.title =
      key +
      ' ' +
      (i + 1) +
      ' · ' +
      part.time.toFixed(2) +
      ' s' +
      (compared ? ' · ' + signed(part.delta) : '')
    bar.append(mark)
    bars.append(bar)
    const row = element('tr', state)
    for (const text of [
      i + 1,
      part.time.toFixed(2) + ' s',
      timeText(times[i]),
      compared ? signed(part.delta) : '—',
    ]) {
      const cell = element('td', '', text)
      cell.dir = 'ltr'
      row.append(cell)
    }
    table.append(row)
  }
  if (compared)
    detail.append(
      element(
        'p',
        '',
        tr(
          'Green is faster than your previous best. Orange is slower.',
          'الأخضر أسرع من أفضل زمن سابق والبرتقالي أبطأ.',
        ),
      ),
    )
  detail.append(table)
  if (top.length) {
    detail.append(
      element('b', '', tr('Fastest clean laps', 'أسرع اللفات النظيفة')),
    )
    const list = element('ol')
    for (const n of top.slice(0, 5)) {
      const item = element('li')
      item.append(element('bdi', '', timeText(n)))
      list.append(item)
    }
    detail.append(list)
  }
  return disclosure(tr('Splits', 'الأزمنة'), bars, detail)
}
export function chainsPanel(run, tr, names) {
  if (!run.chains.length) return null
  const bars = element('span', 'circuit-bars')
  const detail = element('div', 'rally-details')
  const table = element('table')
  detail.hidden = true
  const head = element('tr')
  for (const field of [
    tr('Time', 'الوقت'),
    tr('Links', 'الروابط'),
    tr('Multiplier', 'المضاعف'),
    tr('Points', 'النقاط'),
  ]) {
    const col = element('th', '', field)
    col.scope = 'col'
    head.append(col)
  }
  table.append(head)
  // The bars read in time order. Rows show the highest-value banks first.
  for (const chain of run.chains.slice().sort((a, b) => a.at - b.at)) {
    const bar = element(
      'span',
      chain.points === run.longest ? 'faster' : 'first',
    )
    const mark = element('i')
    mark.style.height = Math.max(10, (100 * chain.points) / run.longest) + '%'
    bar.title = timeText(chain.at) + ' · ' + chain.points
    bar.append(mark)
    bars.append(bar)
  }
  for (const chain of run.chains) {
    const row = element('tr', chain.points === run.longest ? 'faster' : '')
    for (const text of [
      timeText(chain.at),
      chain.links,
      '×' + chain.multiplier,
      chain.points,
    ]) {
      const cell = element('td', '', text)
      cell.dir = 'ltr'
      row.append(cell)
    }
    table.append(row)
  }
  detail.append(
    element(
      'p',
      '',
      tr('Banked chains  ', 'سلاسل محفوظة  ') +
        run.banked +
        '   ·   ' +
        tr('By braking  ', 'بالكبح  ') +
        run.cashouts,
    ),
  )
  detail.append(table)
  const stats = element('p')
  for (const [key, metres] of Object.entries(run.highs)) {
    const text =
      names[key] +
      '  ' +
      (metres > 0 ? Math.max(1, Math.round(metres)) + ' m' : '—')
    if (stats.childElementCount) stats.append('   ·   ')
    stats.append(element('bdi', '', text))
  }
  detail.append(stats)
  return disclosure(tr('Top chains', 'أفضل السلاسل'), bars, detail)
}
function disclosure(title, bars, detail) {
  const block = element('section', 'rally-splits')
  const toggle = element('button', 'rally-toggle')
  toggle.setAttribute('aria-expanded', 'false')
  const label = element('span', '', title)
  const arrow = element('i', '', '+')
  arrow.setAttribute('aria-hidden', 'true')
  toggle.append(label, bars, arrow)
  block.append(toggle, detail)
  toggle.onclick = () => {
    const opening = detail.hidden
    detail.hidden = !opening
    toggle.setAttribute('aria-expanded', String(opening))
    arrow.textContent = opening ? '−' : '+'
    const parent = block.closest('.finish-body')
    if (parent)
      parent.scrollTop = opening
        ? parent.scrollTop +
          toggle.getBoundingClientRect().top -
          parent.getBoundingClientRect().top -
          10
        : 0
  }
  return block
}
