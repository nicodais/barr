import { timeText } from './sprint.js'
import { cue } from './gate-sprint.js'
import { sessionReport, rankName } from './series.js'

import { splitsPanel, signed } from './splits.js'
export function nextCut(rank, gold) {
  return [gold * 1.42, gold * 1.15, gold, gold][rank]
}
export function circuits(g, tr) {
  let previous = [],
    title = '',
    lap,
    gate,
    peak = 0
  const name = () =>
    g.settings.region === 'sunbowl'
      ? tr('Sirocco Bowl', 'حلبة سيروكو')
      : tr('Wadi Switchback', 'منعطفات الوادي')
  const hud = g.lapHud
  const clear = () => {
    lap = g.lap
    gate = 0
    peak = 0
    previous = g.race?.best?.splits?.slice() || []
    title = lap
      ? lap.course.stageId >= 0
        ? tr('Tour · Stage ', 'الجولة · مرحلة ') + (1 + lap.course.stageId)
        : name()
      : ''
  }
  function tick() {
    if (lap !== g.lap) clear()
    if (!lap || !g.finish.element.hidden || g.choosing || g.photo.active) return
    if (lap.gate !== gate) {
      if (lap.gate > gate) cue(g, false)
      gate = lap.gate
    }
    if (!g.vehicle.telemetry.rolledOver)
      peak = Math.max(peak, Math.round(g.vehicle.telemetry.speedKph))
    // Reuse the existing small readout so warnings and times stay in view on phones.
    if (
      lap.recovered ||
      lap.returned > 0 ||
      lap.wrongWay ||
      (lap.splitUntil > lap.elapsed && lap.split != null)
    )
      return
    const gold = g.race.gold
    if (!lap.best) {
      hud.best.textContent =
        tr('Bronze ', 'برونزية ') + nextCut(0, gold).toFixed(1) + ' s'
    } else if (lap.last && lap.elapsed < 6) {
      hud.best.textContent = tr('Last ', 'الأخيرة ') + timeText(lap.last)
    }
  }
  function finish(stage, r, nextStage) {
    if (!lap || lap !== g.lap) clear()
    cue(g, true)
    const gold = g.race.gold
    const label = stage ? tr(stage.title, stage.arabic) : name()
    const prefix = stage
      ? tr('Tour', 'الجولة') + ' ' + (stage.index + 1) + '/12'
      : tr('Lap ', 'لفة ') + (lap.lap - 1)
    const graph = splitsPanel(
      [...r.splits, r.time],
      [...previous, r.prev],
      tr,
      { top: r.times },
    )
    const target =
      r.medal < 3 ? nextCut(r.medal, gold) : Math.min(r.prev || gold, gold)
    const chase = r.comparison
    const toNext =
      tr('Find ', 'اختصر ') +
      (Math.ceil((r.time - target) * 100) / 100).toFixed(2) +
      tr(' s for ', ' ث لنيل ') +
      rankName(r.medal + 1, tr)
    const advice = !r.clean
      ? tr(
          'Recovery makes this a practice lap. Stay inside the barriers to set a time.',
          'هذه لفة تدريب بسبب الاستعادة. ابق داخل الحواجز لتسجيل زمنك.',
        )
      : (r.medal < 3 ? toNext : tr('Gold pace', 'سرعة ذهبية')) +
        (chase
          ? tr(' · Gate ', ' · بوابة ') +
            chase.gate +
            '  +' +
            chase.loss.toFixed(2) +
            ' s'
          : r.medal === 3
            ? tr(
                ' · Race your ghost on the next run',
                ' · سابق شبحك في الجولة التالية',
              )
            : '')
    const note = !r.saved
      ? tr('This time could not be saved', 'تعذّر حفظ الزمن')
      : r.record
        ? tr('Personal best', 'أفضل زمن') +
          (r.prev ? '  ' + signed(r.time - r.prev) : '')
        : r.prev
          ? tr('Best ', 'الأفضل ') +
            timeText(r.prev) +
            (r.clean ? '   ' + signed(r.time - r.prev) : '')
          : tr(
              'Clean laps count for medals',
              'اللفات النظيفة تُحتسب للميداليات',
            )
    const moveOn = () => {
      g.highlights.reset()
      g.finish.element.hidden = true
      g.input.touch.resetState?.()
      clear()
      if (stage) nextStage()
      else {
        // Preserve the rolling start and the timer's subframe remainder.
        // Never count time spent reading the report.
        g.lastTime = performance.now()
        g.accumulator = 0
      }
    }
    sessionReport(g, tr, {
      id: stage ? 'tour' : 'derby',
      rank: r.medal,
      title: prefix + '   /   ' + label,
      score: timeText(r.time),
      record: note,
      tip: advice,
      medal: r.clean ? rankName(r.medal, tr) : tr('Practice', 'تدريب'),
      facts: [
        [peak + ' km/h', tr('Top speed', 'السرعة القصوى')],
        [r.jump.toFixed(1) + ' m', tr('Best jump', 'أفضل قفزة')],
        [r.drift.toFixed(1) + ' m', tr('Drift', 'الانزلاق')],
      ],
      graph,
      next: [
        stage
          ? tr('Next stage', 'المرحلة التالية')
          : tr('Next lap', 'اللفة التالية'),
        moveOn,
      ],
    })
    // Derby can resume the same race object after the report.
    g.race.result = undefined
  }
  clear()
  return { tick, finish, title: () => (g.lap ? title : '') }
}
