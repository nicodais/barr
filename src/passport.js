import { machines, reward } from './club.js'
const key = 'shamal.passport.1'
const areas = ['liwa', 'badayer', 'fossilrock', 'lahbab']
const cars = Object.keys(machines)
export const challenges = [
  ['pace', 'Hold 95 km/h for 3 seconds', 'حافظ على ٩٥ كم/س لثلاث ثوانٍ'],
  ['slide', 'Hold a drift for 1.5 seconds', 'انزلق لثانية ونصف'],
  ['air', 'Land a 12 m jump cleanly', 'اهبط بسلاسة بعد قفزة ١٢ م'],
]
export const treasures = [
  ['relic', 'Find the buried 4×4', 'اعثر على المركبة المدفونة'],
  ['camera', 'Photograph a landmark', 'صوّر معلماً'],
  ['arc', 'Drift beside a landmark', 'انزلق قرب معلم'],
]
export const finishes = ['stock', 'steel', 'alloy', 'beadlock']
const book = { won: {}, rim: {}, favorite: 'wagon' }
try {
  const data = JSON.parse(localStorage.getItem(key))
  if (cars.includes(data?.favorite)) book.favorite = data.favorite
  for (const k of cars) {
    if (finishes.includes(data?.rim?.[k])) book.rim[k] = data.rim[k]
    for (const [job] of challenges)
      if (data?.won?.[k + job] === true) book.won[k + job] = true
  }
  for (const id of areas)
    for (const [job] of treasures)
      if (data?.won?.[id + job] === true) book.won[id + job] = true
} catch {}
export const passport = globalThis.ShamalStart?.passport ?? book
export const mastery = (id) =>
  challenges.reduce((n, [k]) => n + Number(!!passport.won[id + k]), 0)
export function rimFor(id) {
  const style = passport.rim[id]
  return finishes.indexOf(style) > 0 && finishes.indexOf(style) <= mastery(id)
    ? style
    : null
}
export function savePassport() {
  try {
    localStorage.setItem(key, JSON.stringify(passport))
    return true
  } catch {
    return false
  }
}
export function award(id, task) {
  const entry = id + task
  if (
    passport.won[entry] ||
    !(
      cars.includes(id) ? challenges : areas.includes(id) ? treasures : []
    ).some(([k]) => k === task)
  )
    return false
  passport.won[entry] = true
  if (savePassport()) reward(50, 70)
  return true
}
export function shelf(parent, tr) {
  const group = document.createElement('details')
  group.className = 'driver-shelf'
  const label = document.createElement('summary')
  label.textContent =
    tr('Trophy cabinet', 'خزانة الكؤوس') +
    '   ' +
    Object.keys(passport.won).length +
    ' / 24'
  group.append(label)
  for (const id of [...cars, ...areas]) {
    const row = document.createElement('div')
    const title = document.createElement('strong')
    const names = [
      ['Liwa', 'ليوا'],
      ['Al Badayer', 'البداير'],
      ['Fossil Rock', 'صخرة الأحافير'],
      ['Lahbab', 'لهباب'],
    ]
    title.textContent = machines[id] || tr(...names[areas.indexOf(id)])
    row.append(title)
    for (const [k, en, ar] of machines[id] ? challenges : treasures) {
      const text = document.createElement('span')
      text.textContent = (passport.won[id + k] ? '✓ ' : '○ ') + tr(en, ar)
      if (passport.won[id + k]) text.className = 'collected'
      row.append(text)
    }
    group.append(row)
  }
  parent.append(group)
}
