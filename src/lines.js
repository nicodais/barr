// The browser owns storage and the existing player keys. Only the results
// of a bank are persisted. Missing or unavailable storage is non-fatal.
import {
  applyRecord,
  DriveScore,
  scoreBook,
  targets,
} from './gameplay/scoring.js'
import { openDriveMedal } from './club.js'
export { Line, bankWindow, earned, targets } from './gameplay/scoring.js'

export function lineBook(region, storage) {
  const book = scoreBook()
  try {
    const record = JSON.parse(
      (storage ?? localStorage).getItem('shamal.lines.1.' + region),
    )
    for (const key of Object.keys(book)) {
      const value = record?.[key]
      if (Number.isFinite(value) && value >= 0 && value < 1e8) book[key] = value
    }
  } catch {}
  return book
}

function save(region, book, storage) {
  try {
    ;(storage ?? localStorage).setItem(
      'shamal.lines.1.' + region,
      JSON.stringify(book),
    )
  } catch {}
}

export function bankRecord(region, book, result, storage) {
  const { won, best, dirty } = applyRecord(region, book, result)
  if (dirty) save(region, book, storage)
  return { best, won }
}

// The adapter samples the existing stats tick. Drawing a frame never
// advances a chain, spends a multiplier or writes a new record.
export function attachScoring(g, ghost, view) {
  const region = () =>
    !g.lap &&
    !g.karak &&
    g.settings.duneBash &&
    Object.hasOwn(targets, g.settings.region)
      ? g.settings.region
      : ''
  const scoring = new DriveScore((event, area, book) => {
    if (event.type === 'bank') {
      if (event.dirty) save(area, book)
      openDriveMedal('sport', event.medals)
    }
    view.notify(event)
  })
  const line = (g.skillLine = scoring.line)
  function refresh() {
    const area = region()
    if (area === scoring.area) return
    scoring.select(area, area ? lineBook(area) : null)
    view.select(area, scoring.book)
  }
  const reset = g.stats.reset.bind(g.stats),
    step = g.stats.update.bind(g.stats)
  g.stats.reset = (all = false) => {
    reset(all)
    if (!g.race?.result) g.highlights?.reset()
    ghost.hide()
    scoring.reset(g.vehicle.telemetry.rolledOver)
    view.reset(all)
  }
  g.stats.update = (t, x, z, dt) => {
    step(t, x, z, dt)
    refresh()
    if (view.enabled() && scoring.area && !g.challenge) {
      scoring.step(t, x, z, dt, g.input.vehicle)
      ghost.sample(scoring.area, line)
    } else ghost.hide()
  }
  return { line, region, refresh }
}
