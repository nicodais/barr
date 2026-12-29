// The host clock respects Gulf Standard Time. Work in integer days so each
// offline copy gets the same route even on a phone set to another time zone.
const dayMs = 86400000
export function localDate(now = Date.now()) {
  return new Date(now + 4 * 3600000)
    .toISOString()
    .slice(0, 10)
    .replaceAll('-', '')
}

const terrains = ['wadi', 'liwa', 'lahbab', 'fossilrock', 'badayer']
const light = ['sunset', 'dawn', 'day']
export function dailyRoute(day) {
  if (typeof day !== 'string' || !/^20\d{6}$/.test(day)) return null
  const year = +day.slice(0, 4),
    month = +day.slice(4, 6) - 1,
    date = +day.slice(6, 8)
  const t = Date.UTC(year, month, date)
  if (localDate(t) !== day) return null
  // A five-day rotation with four different criss-crosses through the
  // open regions. Wadi Sabr changes the start and next numbered gate.
  const d = t / dayMs
  const group = Math.floor(d / terrains.length)
  const index = d % terrains.length
  const region = terrains[index ? 1 + ((index - 1 + group) % 4) : 0]
  return {
    day,
    region,
    light: light[(d + Math.floor(group / 5)) % 3],
    start: region === 'wadi' ? (group * 7) % 24 : 0,
  }
}

export function dailyCode(day, score) {
  return dailyRoute(day) &&
    Number.isSafeInteger(score) &&
    score >= 0 &&
    score <= 99999
    ? 'D' + day.slice(2) + '-' + score
    : ''
}

const key = 'shamal.karak.calendar.v1'
function readRecords() {
  try {
    const a = JSON.parse(localStorage.getItem(key))
    if (Array.isArray(a))
      return a.filter(
        (r) =>
          r &&
          dailyRoute(r.day) &&
          Number.isSafeInteger(r.best) &&
          r.best >= 0 &&
          Number.isSafeInteger(r.runs) &&
          r.runs > 0,
      )
  } catch {}
  return []
}
export function dailyRecord(day) {
  return readRecords().find((r) => r.day === day) || { day, best: 0, runs: 0 }
}
export function saveDaily(day, score) {
  if (!dailyCode(day, score)) return
  const row = dailyRecord(day)
  row.best = Math.max(row.best, score)
  row.runs++
  const rest = readRecords()
    .filter((r) => r.day !== day)
    .slice(0, 29)
  try {
    localStorage.setItem(key, JSON.stringify([row, ...rest]))
  } catch {}
}

// Attach a stock setup to this race only. Preserve the saved car, tyre
// pressure and accessibility preferences when a menu setting writes to disk.
export function dailyVehicle(settings) {
  const saved = {
    vehicle: settings.vehicle,
    tyrePressure: settings.tyrePressure,
    dayCycle: settings.dayCycle,
  }
  settings.vehicle = { ...settings.vehicle, body: 'wagon' }
  settings.tyrePressure = 'mixed'
  settings.dayCycle = false
  Object.defineProperty(settings, 'toJSON', {
    configurable: true,
    value() {
      return { ...this, ...saved }
    },
  })
}
