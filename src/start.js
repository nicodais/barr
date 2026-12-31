// Only the launch screens and local records belong on the initial path.
// The 3D bundle registers its setup view once a driver picks a vehicle.
import { passport } from './passport.js'
import { career, machines } from './club.js'
import { clubMenu } from './club-menu.js'
import { element } from './series.js'
import { modes, linkedMode } from './modes.js'
import { activeChallenge } from './karak-challenge.js'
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

const target = activeChallenge(params.get('challenge'))
const preset = target ? 'karak' : linkedMode(params.get('mode'))
let id,
  body,
  view,
  pending = false,
  closed = false
// Start this on a committed vehicle choice only. A rejected preload must
// have a handler even when the runtime script itself fails to download.
let moduleReady
// Queue the same two compressed meshes while the browser parses the engine.
// Hand off each promise once and release the buffer after consumption.
const wildlife = new Map()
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
  wildlife,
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
  passport,
  chooseRace,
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
for (const [key, en, arabic, desc, hint, path] of modes) {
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
  screen('race', tr('Choose your mode', 'اختر نمط اللعب'))
  focus(
    [...choices.children].find((b) => b.dataset.race === (id || preset)) ||
      choices.firstElementChild,
  )
}
function chooseRace(key) {
  const entry = modes.find(([id]) => id === key)
  if (closed || !entry) return
  id = key
  body = null
  race.textContent = tr(entry[1], entry[2])
  screen('vehicle', tr('Choose your vehicle', 'اختر المركبة'))
  cars.replaceChildren()
  for (const [key, [arabic, desc, hint]] of Object.entries(vehicles)) {
    const b = element('button', 'ride-choice')
    b.dataset.vehicle = key
    if (passport.favorite === key) b.classList.add('favourite-car')
    const photo = element('img')
    photo.alt = ''
    photo.width = 560
    photo.height = 296
    photo.src = window.shamalAsset('/field/ride-' + key + '.webp')
    b.append(
      photo,
      element('strong', '', tr(machines[key], arabic)),
      element('span', '', tr(desc, hint)),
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
  screen('setup', tr('Drive setup', 'إعداد القيادة'))
  if (view) {
    setup.hidden = false
    view.configure(id, body)
    focus(view.start, false)
    return
  }
  notice.hidden = false
  notice.textContent = tr('Loading options…', 'جار تحميل الخيارات…')
  if (pending) return
  pending = true
  const failed = () => {
    pending = false
    if (!menu.active) return
    notice.textContent = tr(
      'Couldn’t load options. Check your connection.',
      'تعذّر تحميل الخيارات. تحقق من اتصالك.',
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
    if (!navigator.connection?.saveData && !wildlife.size) {
      wildlife.set('camel', compressed('camel', 1618728))
      wildlife.set('gazelle', compressed('gazelle', 1274524))
    }
  }
}
retry.onclick = showSetup
race.onclick = showRaces
ride.onclick = () => chooseRace(id)
back.onclick = () => (menu.active ? chooseRace(id) : showRaces())
showRaces()
