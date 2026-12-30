// Only the launch screens and local records belong on the initial path.
// The 3D bundle registers its setup view once a driver picks a vehicle.
import { career, machines } from './club.js'
import { clubMenu } from './club-menu.js'
import { element } from './series.js'
import { dailyRoute } from './karak-calendar.js'
import { parseChallenge } from './karak-challenge.js'
import { navigation } from './start-input.js'
import { compressed } from './launch-stream.js'

const runtime = document.currentScript.dataset.runtime
const entry = document.getElementById('entry-css')
if (entry) {
  // A single non-blocking request. Switching an existing sheet's media
  // from print to screen can cause WebKit to transfer the file twice.
  const styles = document.createElement('link')
  styles.rel = 'stylesheet'
  styles.href = entry.dataset.full
  styles.onload = () => {
    entry.remove()
    styles.onload = null
  }
  document.head.append(styles)
}
const params = new URLSearchParams(location.search)
let ar = false
try {
  ar = localStorage.getItem('shamal.options.language') === 'ar'
} catch {}
document.documentElement.lang = ar ? 'ar' : 'en'
const tr = (en, arabic) => (ar ? arabic : en)
const races = [
  [
    'sprint',
    'Gate Sprint',
    'سباق البوابات',
    'Beat rivals through 10 gates',
    'تجاوز منافسيك عبر ١٠ بوابات',
    'M5 21V3m0 1h7l1 2h7v9h-7l-1-2H5M9 4v9m7-7v9M5 8.5h7l1 2h7',
  ],
  [
    'derby',
    'Derby',
    'ديربي',
    'Set your fastest lap',
    'سجّل أسرع لفة',
    'M12 6a7.5 7.5 0 1 1-7.5 7.5A7.5 7.5 0 0 1 12 6ZM9 3h6m-3 0v3m5.5 2.5L20 6m-8 7.5 3-3',
  ],
  [
    'tour',
    'Desert Tour',
    'جولة الصحراء',
    'Race across 12 stages',
    'تنافس في ١٢ مرحلة',
    'M7 3h10v6a5 5 0 0 1-10 0ZM7 5H3v2q0 5 5 5m9-7h4v2q0 5-5 5m-4 2v5m-4 2h8',
  ],
  [
    'expedition',
    'Expeditions',
    'الرحلات',
    'Master five desert routes',
    'أتقن خمسة مسارات',
    'M2 19 10 5l5 9 3-5 5 10H2Zm5-9 3 2 2-2',
  ],
  [
    'bash',
    'Style Rush',
    'تحدي المهارات',
    'Chain tricks in 60 seconds',
    'اربط الحركات في ٦٠ ثانية',
    'M14 2 4 14h7l-1 8 10-12h-7z',
  ],
  [
    'roam',
    'Trail Hunt',
    'صيد العلامات',
    'Find six flags in any order',
    'اجمع ستة أعلام بأي ترتيب',
    'M7 17h9a3 3 0 1 0 0-6H8a3 3 0 1 1 0-6h6M7 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0ZM20 5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z',
  ],
  [
    'karak',
    'Karak Rush',
    'توصيل الكرك',
    'Deliver hot tea against the clock',
    'وصّل الكرك قبل انتهاء الوقت',
    'M5 9h14l-2 12H7L5 9Zm1 4h12M9 6c2-2-2-2 0-4m5 4c2-2-2-2 0-4',
  ],
  [
    'daily',
    'Daily Cup',
    'كأس اليوم',
    'Today’s Karak course',
    'مسار الكرك اليومي',
    'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16M9 15l2 2 4-4',
  ],
  [
    'sport',
    'Dune Bash',
    'تطعيس',
    'Drift and jump freely',
    'انزلق واقفز بحرية',
    'M2 16c6 0 8-9 19-9-4 1-6 5-5 9m-5 3c4 0 6-3 11-3M3 9l3-3-3-3m5 6 3-3-3-3',
  ],
  [
    'free',
    'Free Roam',
    'تجوال حر',
    'Explore at your own pace',
    'استكشف على مهلك',
    'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM16 8l-2 6-6 2 2-6z',
  ],
]
const vehicles = {
  wagon: ['دفع رباعي', 'Stable on steep dunes', 'ثبات على الكثبان'],
  pickup: ['بيك أب', 'Heavy with strong grip', 'ثقيل وتماسكه قوي'],
  buggy: ['باغي', 'Light and agile', 'خفيف ورشيق'],
  moto: ['دراجة صحراوية', 'Fast and responsive', 'سريعة وحساسة'],
}
function icon(path) {
  return (
    '<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    path +
    '"/></svg>'
  )
}
const root = element('main', 'start-menu')
root.dir = ar ? 'rtl' : 'ltr'
root.style.setProperty(
  '--cover',
  'url("' + window.shamalAsset('/field/liwa.webp') + '")',
)
const mast = element('header', 'start-header')
const brand = element('div', 'start-brand', 'Shamal')
brand.dir = 'ltr'
const lang = element('button', 'language', tr('العربية', 'English'))
lang.lang = ar ? 'en' : 'ar'
lang.onclick = () => {
  try {
    localStorage.setItem('shamal.options.language', ar ? 'en' : 'ar')
  } catch {
    return
  }
  location.reload()
}
mast.append(brand, lang)
const panel = element('div', 'start-panel')
const heading = element('div', 'start-heading')
const label = element('h1')
label.setAttribute('aria-live', 'polite')
const count = element('span', 'step-count')
count.dir = 'ltr'
const back = element('button', 'go-back')
back.textContent = tr('Back', 'رجوع')
back.setAttribute('aria-label', tr('Back', 'رجوع'))
heading.append(back, label, count)
const choices = element('div', 'race-list')
const cars = element('div', 'ride-list')
const setup = element('div', 'setup-view')
const notice = element('div', 'start-status')
notice.setAttribute('role', 'status')
const retry = element('button', 'start-retry', tr('Try again', 'حاول مجدداً'))
const trail = element('div', 'start-trail')
const race = element('button', 'race-link')
const ride = element('button', 'ride-link')
trail.append(race, ride)
panel.append(heading, trail, choices, cars, setup, notice, retry)
root.append(mast, panel)
document.getElementById('ui').append(root)
document.getElementById('loader')?.remove()
document.body.classList.add('choosing-car')

const target = parseChallenge(params.get('challenge'))
const requested = params.get('daily')
const daily = target?.day || (dailyRoute(requested) ? requested : null)
const mode = params.get('mode')
const preset =
  daily || requested === 'today'
    ? 'daily'
    : target
      ? 'karak'
      : params.has('expedition')
        ? 'expedition'
        : { bash: 'sport', roam: 'free', rush: 'bash', hunt: 'roam' }[mode] ||
          mode
let id,
  body,
  view,
  pending = false,
  closed = false
// Start this on a committed vehicle choice only. A rejected preload must
// have a handler even when the runtime script itself fails to download.
let moduleReady
async function loadPhysics() {
  const bytes = await compressed('drive', __PHYSICS_BYTES__)
  if (bytes) {
    try {
      return await WebAssembly.compile(bytes)
    } catch {}
  }
  const response = await fetch(window.shamalAsset('/launch/drive.wasm'))
  if (!response.ok) throw Error('Could not load vehicle physics')
  return WebAssembly.compile(await response.arrayBuffer())
}
const menu = (window.ShamalStart = {
  physics() {
    if (!moduleReady) {
      moduleReady = loadPhysics()
      moduleReady.catch(() => {
        moduleReady = null
      })
    }
    return moduleReady
  },
  root,
  mast,
  career,
  chooseRace,
  daily,
  get race() {
    return id
  },
  get body() {
    return body
  },
  get active() {
    return !closed && root.dataset.step === 'setup' && !!body
  },
  bind(controller) {
    view = controller
    pending = false
    setup.replaceChildren(view.element)
    if (body) showSetup()
  },
  loading() {
    closed = true
    stop()
    screen('loading', tr('Loading', 'جار التحميل'))
    notice.hidden = false
    notice.textContent = race.textContent + ' · ' + ride.textContent
    root.inert = true
    mast.querySelector('nav').hidden = true
  },
  progress(en, arabic) {
    if (closed) label.textContent = tr(en, arabic)
  },
  close() {
    root.remove()
    club.remove()
    view?.remove()
    delete window.ShamalStart
  },
})
const club = clubMenu(menu, tr)
const stop = navigation(menu, club)
for (const [key, en, arabic, desc, hint, path] of races) {
  const b = element('button', 'race-choice')
  b.dataset.race = key
  b.innerHTML = icon(path)
  b.append(
    element('strong', '', tr(en, arabic)),
    element('span', '', tr(desc, hint)),
  )
  b.onclick = () => chooseRace(key)
  if (key === preset) b.classList.add('requested')
  choices.append(b)
}
function screen(step, title) {
  root.dataset.step = step
  const n = ['race', 'vehicle', 'setup'].indexOf(step) + 1
  count.textContent = '0' + n + ' / 03'
  count.hidden = !n
  label.textContent = title
  back.hidden = n < 2
  trail.hidden = n < 2
  ride.hidden = n !== 3
  choices.hidden = n !== 1
  cars.hidden = n !== 2
  setup.hidden = true
  notice.hidden = retry.hidden = true
  root.scrollTop = 0
}
function focus(item, reveal = true) {
  item?.focus({ preventScroll: true })
  if (reveal && item?.getBoundingClientRect().bottom > innerHeight)
    item.scrollIntoView({ block: 'nearest' })
}
function showRaces() {
  body = null
  screen('race', tr('Choose your race', 'اختر السباق'))
  focus(
    [...choices.children].find((b) => b.dataset.race === (id || preset)) ||
      choices.firstElementChild,
  )
}
function chooseRace(key) {
  if (closed) return
  id = key
  body = null
  const entry = races.find((r) => r[0] === id)
  race.textContent = tr(entry[1], entry[2])
  screen('vehicle', tr('Choose your vehicle', 'اختر المركبة'))
  cars.replaceChildren()
  for (const [key, [arabic, desc, hint]] of Object.entries(vehicles)) {
    if (id === 'daily' && key !== 'wagon') continue
    const b = element('button', 'ride-choice')
    b.dataset.vehicle = key
    const photo = element('img')
    photo.alt = ''
    photo.width = 560
    photo.height = 296
    photo.src = window.shamalAsset('/field/ride-' + key + '.webp')
    b.append(
      photo,
      element('strong', '', tr(machines[key], arabic)),
      element(
        'span',
        '',
        id === 'daily'
          ? tr(
              'Stock wagon required for all drivers',
              'نفس المركبة القياسية للجميع',
            )
          : tr(desc, hint),
      ),
    )
    b.onclick = () => {
      if (root.dataset.step !== 'vehicle' || !cars.contains(b)) return
      body = key
      ride.textContent = tr(machines[key], arabic)
      showSetup()
    }
    cars.append(b)
  }
  focus(cars.firstElementChild)
}
function showSetup() {
  screen('setup', tr('Race setup', 'إعداد السباق'))
  if (view) {
    setup.hidden = false
    view.configure(id, body)
    focus(view.start, false)
    return
  }
  notice.hidden = false
  notice.textContent = tr('Loading race options…', 'جار تحميل خيارات السباق…')
  if (pending) return
  pending = true
  const failed = () => {
    pending = false
    if (!menu.active) return
    notice.textContent = tr(
      'Couldn’t load race options. Check your connection.',
      'تعذّر تحميل خيارات السباق. تحقق من اتصالك.',
    )
    retry.hidden = false
    focus(retry)
  }
  if (window.shamalLoad) {
    window.shamalLoad()
  } else {
    menu.physics()
    const script = element('script')
    script.src = runtime
    script.onerror = () => {
      script.remove()
      failed()
    }
    script.onload = () => {
      if (!view) failed()
    }
    document.head.append(script)
  }
}
retry.onclick = showSetup
race.onclick = showRaces
ride.onclick = () => chooseRace(id)
back.onclick = () => (menu.active ? chooseRace(id) : showRaces())
showRaces()
