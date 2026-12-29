import { routes, bestOf, timeText } from './sprint.js'
import { targets, lineBook, earned } from './lines.js'
import { highScore } from './karak-challenge.js'
import { bestResult } from './challenges.js'
import { restore, stampCount } from './club.js'
import { survey } from './route-chart.js'
const el = (q) => document.querySelector(q)
const names = {
  liwa: ['Liwa', 'ليوا'],
  fossilrock: ['Fossil Rock', 'صخرة الأحافير'],
  badayer: ['Al Badayer', 'البداير'],
  lahbab: ['Lahbab', 'لهباب'],
}
const places = Object.keys(names)
let region = places.includes(location.hash.slice(1))
  ? location.hash.slice(1)
  : 'liwa'
let ar = false
try {
  ar = localStorage.getItem('shamal.options.language') === 'ar'
} catch {}
const tr = (a, b) => (ar ? b : a)
const units = {
  air: ['Jump', 'قفزة'],
  drift: ['Drift', 'انزلاق'],
  carve: ['Side slope', 'منحدر جانبي'],
  links: ['Linked moves', 'حركات متتالية'],
  switches: ['Switchback', 'تغيير اتجاه'],
  points: ['Saved chain', 'نقاط السلسلة'],
  speed: ['Speed', 'السرعة'],
}
const fmt = (key, n) =>
  Math.floor(n).toLocaleString('en-US') +
  (['air', 'carve', 'drift'].includes(key)
    ? ' m'
    : key === 'speed'
      ? ' km/h'
      : '')
const stat = (caption, number) =>
  '<div class="stat"><span>' +
  caption +
  '</span><b dir="ltr">' +
  number +
  '</b></div>'
function update() {
  const c = routes[region],
    score = lineBook(region),
    time = bestOf(c)
  const map = survey(c, () => 0)
  const tea = highScore(region)
  const rush = bestResult('bash', region)
  const hunt = bestResult('roam', region)
  let stamps = 0
  try {
    stamps = stampCount(
      restore(JSON.parse(localStorage.getItem('shamal.workshop.1'))),
    )
  } catch {}
  const total = places.reduce((x, k) => x + earned(k, lineBook(k)), 0)
  el('#total').textContent = total + ' / 16'
  document
    .querySelectorAll('.tabs button')
    .forEach((b) =>
      b.setAttribute('aria-pressed', String(b.dataset.place === region)),
    )
  const briefing = targets[region]
    .map(([id, goal]) => {
      const hit = score[id] >= goal
      return `<li class="${hit ? 'done' : ''}"><span>${tr(...units[id])}</span><b dir="ltr">${hit ? '✓ ' : ''}${fmt(id, score[id])} / ${fmt(id, goal)}</b></li>`
    })
    .join('')
  const dots = c.gates
    .map((g, i) => {
      const x = map.mapX(g.x),
        z = map.mapZ(g.z)
      return `<circle cx="${x}" cy="${z}" r="3.5" fill="#fff0dc"/><text fill="#151210" x="${x}" y="${z + 1.45}" font-size="4.4" text-anchor="middle">${i + 1}</text>`
    })
    .join('')
  const medals = c.medals
    .map(
      (t, i) =>
        (time?.time <= t ? '✓ ' : '') +
        tr(['Bronze', 'Silver', 'Gold'][i], ['برونزية', 'فضية', 'ذهبية'][i]) +
        ' <bdi dir="ltr">' +
        t +
        ' s</bdi>',
    )
    .join('   ·   ')
  const html = `<div class="numbers">
   ${stat(tr('Best chain', 'أفضل سلسلة'), fmt('points', score.points))}
   ${stat(tr('Gate Sprint', 'سباق البوابات'), time ? timeText(time.time) : '—')}
   ${stat(tr('Karak Rush', 'تحدي الكرك'), tea ? fmt('points', tea) : '—')}
   ${stat(tr('Style Rush', 'تحدي المهارات'), rush ? fmt('points', rush) : '—')}
   ${stat(tr('Trail Hunt', 'صيد العلامات'), hunt ? timeText(hunt) : '—')}
   ${stat(tr('Series medals', 'ميداليات السلسلة'), stamps + ' / 21')}
   </div>
   <div class="pair">
    <svg viewBox="-24 0 152 100" dir="ltr" aria-label="${tr(...names[region])}" role="img">
      <defs><pattern width="10" height="10" patternUnits="userSpaceOnUse" id="grid">
       <path d="M0 10V0H10" stroke="#392f29" stroke-width=".31" fill="none"/></pattern></defs>
      <path fill="url(#grid)" d="M-24 0h152v100H-24z"/>
      <polyline fill="none" stroke="#fa622a" stroke-width="1.4" points="${map.path}"/>
      <circle cx="${map.mapX(c.x)}" cy="${map.mapZ(c.z)}" r="3" fill="#fa622a"/>
      ${dots}
      <text x="-17" y="11" fill="#ffbb8c" font-size="5.4" font-family="Race">${(c.length / 1000).toFixed(2)} KM</text>
    </svg>
    <section>
     <small class="eyebrow">${tr('Dune Bash', 'تطعيس')} · ${earned(region, score)}/4</small>
     <h3>${tr(...names[region])}</h3>
     <ul>${briefing}</ul>
     <small>${tr('Gate Sprint targets', 'أزمنة سباق البوابات')}</small>
     <p class="detail">${medals}</p>
    </section>
   </div>`
  el('#record').innerHTML = html
  el('#drive').textContent = tr(
    'Drive in ' + names[region][0],
    'انطلق في ' + names[region][1],
  )
  el('#drive').href = '/?mode=bash&terrain=' + region
  el('#rush').href = '/?mode=rush&terrain=' + region
  el('#hunt').href = '/?mode=hunt&terrain=' + region
}
function show() {
  document.documentElement.lang = tr('en', 'ar')
  document.documentElement.dir = tr('ltr', 'rtl')
  document.title = tr('Shamal · Driver log', 'شمال · سجل السائق')
  for (const node of document.querySelectorAll('[data-t]'))
    node.textContent = tr(...node.dataset.t.split('|'))
  el('.lang').textContent = tr('العربية', 'English')
  el('.tabs').replaceChildren(
    ...places.map((id) => {
      const b = document.createElement('button')
      b.textContent = tr(...names[id])
      b.dataset.place = id
      b.onclick = () => {
        region = id
        history.replaceState(null, '', '#' + id)
        update()
      }
      return b
    }),
  )
  update()
}
// Matched frames from a recorded Liwa run. The controls render no game
// scene and keep the same chapter when the reader switches languages.
const phases = [...document.querySelectorAll('.turn button')]
const frames = [...document.querySelectorAll('.turn figure')]
phases.forEach((button, i) => {
  button.onclick = () => {
    phases.forEach((b, j) => {
      b.setAttribute('aria-pressed', String(i === j))
      frames[j].hidden = i !== j
    })
  }
})
el('.lang').onclick = () => {
  ar = !ar
  show()
}
window.addEventListener('pageshow', update)
window.addEventListener('storage', update)
show()
