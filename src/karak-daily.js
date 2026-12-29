import {
  dailyRecord,
  dailyRoute,
  dailyVehicle,
  localDate,
} from './karak-calendar.js'
import { places, style, tr } from './experience.js'
import { spacing } from './wadi.js'

// The date and score are fixed while the driver reviews this setup, even
// if the Dubai day changes between the review and the start.
export function dailyCup(panel, day, target) {
  const spec = dailyRoute(day || localDate())
  const record = dailyRecord(spec.day)
  const sun = {
    sunset: tr('Sunset', 'الغروب'),
    dawn: tr('Dawn', 'الفجر'),
    day: tr('Midday', 'الظهر'),
  }
  const desert =
    spec.region === 'wadi'
      ? tr('Wadi Sabr', 'وادي الصبر') +
        tr(' · Gate ', ' · بوابة ') +
        (spec.start + 1)
      : tr(...places[spec.region])
  const score = target?.day === spec.day ? target.score : null
  const tally =
    score !== null
      ? tr('Beat ', 'تجاوز ') + score
      : record.runs
        ? tr('Best ', 'الأفضل ') + record.best
        : tr('Set your first score', 'سجّل أول نتيجة لك')
  panel.innerHTML =
    '<strong>' +
    desert +
    '</strong><span>' +
    sun[spec.light] +
    ' · 22 PSI · ' +
    spec.day.slice(6) +
    ' / ' +
    spec.day.slice(4, 6) +
    '</span><p>' +
    tr(
      'Keep the Karak in the glass for 60 seconds. Everyone gets the same course and stock wagon.',
      'حافظ على الكرك لمدة ٦٠ ثانية. نفس المسار والمركبة القياسية للجميع.',
    ) +
    '</p><b>' +
    tally +
    '</b>'
  return {
    ...spec,
    score,
    setup(settings) {
      dailyVehicle(settings)
      style.time = spec.light
    },
    startWadi(wadi) {
      return { ...wadi, start: wadi.place(spec.start * spacing) }
    },
  }
}
