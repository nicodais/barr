import { splitsPanel } from './splits.js'
import { finishExtras, focusReport } from './series.js'
import { medalRace } from './medal-race.js'
import { courseNotes } from './route-chart.js'
import { pacer, timeLoss } from './pacers.js'
import { rejoin } from './landing.js'
import { Vector3 } from 'three/webgpu'
import { Sprint, routes, timeText, bestOf } from './sprint.js'
import { sprintFlags } from './sprint-flags.js'

const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const signed = (t) => (t > 0 ? '+' : '−') + Math.abs(t).toFixed(2)
export function cue(g, finished) {
  const bus = g.audio.engine
  if (!bus?.running || g.settings.muted || g.paused) return
  const ctx = bus.ctx,
    t = ctx.currentTime
  const osc = ctx.createOscillator(),
    gain = ctx.createGain()
  const len = finished ? 0.36 : 0.15
  osc.type = 'sine'
  osc.frequency.setValueAtTime(finished ? 950 : 710, t)
  osc.frequency.exponentialRampToValueAtTime(finished ? 1670 : 1110, t + 0.034)
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.exponentialRampToValueAtTime(0.08, t + 0.009)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + len)
  osc.connect(gain).connect(bus.world)
  osc.onended = () => {
    osc.disconnect()
    gain.disconnect()
  }
  osc.start(t)
  osc.stop(t + len + 0.002)
}

export function gateSprint(g, places, tr, enabled) {
  if (!g.lines) return
  const rival = pacer(g)
  const pack = medalRace(g, tr)
  const ui = document.getElementById('ui')
  const el = (tag, name, label) => {
    const node = document.createElement(tag)
    node.className = name
    if (label) node.textContent = label
    if (tag === 'button') node.type = 'button'
    return node
  }
  const write = (el, value) => {
    if (el.textContent !== value) el.textContent = value
  }
  const body = document.body,
    menu = g.menu,
    finish = g.finish.element
  const status = el('div', 'sprint-status')
  const gate = el('b', 'sprint-index'),
    timer = el('b', 'sprint-clock'),
    split = el('b', 'sprint-diff')
  const position = el('b', 'sprint-place')
  status.append(position, gate, timer, split)
  status.dir = 'ltr'
  status.hidden = true
  g.lines.hud.after(status)
  const mark = el('div', 'sprint-mark')
  const arrow = el('i', ''),
    dist = el('b', '')
  const bend = el('span', 'sprint-bend')
  bend.innerHTML =
    '<svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 16v-6c0-3-1-4-4-4H3m4-4L3 6l4 4"/></svg>'
  mark.append(arrow, dist, bend)
  mark.hidden = true
  mark.dir = 'ltr'
  const note = el('div', 'sprint-toast')
  note.hidden = true
  ui.append(mark, note)
  const card = el('section', 'sprint-pause')
  const title = el('div', 'menu-label', tr('Gate sprint', 'سباق البوابات'))
  const route = el('strong', '')
  const brief = el('p', '')
  const start = el('button', 'sprint-button')
  const leave = el(
    'button',
    'sprint-button',
    tr('Return to Dune Bash', 'العودة إلى التطعيس'),
  )
  const chart = courseNotes(g, tr)
  card.append(title, route, chart.panel, brief, pack.row, start, leave)
  g.lines.panel.before(card)
  card.hidden = true
  const roof = new Vector3()
  const turn = new Vector3(),
    pos = new Vector3()
  let run,
    flags,
    prevFinish = null,
    course,
    waiting = false,
    completed = false
  const medals = [
    tr('Finished', 'النهاية'),
    tr('Bronze', 'برونزية'),
    tr('Silver', 'فضية'),
    tr('Gold', 'ذهبية'),
  ]
  const area = () => routes[g.lines.area()]
  const place = () =>
    places[g.settings.region]?.[
      document.documentElement.lang === 'ar' ? 1 : 0
    ] || g.settings.region
  function dismiss() {
    if (prevFinish) {
      finish.replaceChildren(...prevFinish)
      prevFinish = null
      finish.classList.remove('sprint-complete')
      finish.hidden = true
    }
    completed = false
    waiting = false
  }
  function summary() {
    if (completed || !run?.done) return
    completed = true
    prevFinish = Array.from(finish.childNodes)
    finish.classList.add('sprint-complete')
    const frame = el('div', 'finish-body')
    const h = el(
      'div',
      'sprint-heading',
      place() + '   /   ' + tr('Gate sprint', 'سباق البوابات'),
    )
    const result = el('div', 'sprint-time')
    const clock = el('strong', '', timeText(run.clock))
    clock.dir = 'ltr'
    const badge = el('b', '', medals[run.medal])
    badge.dataset.medal = run.medal
    result.append(clock, badge)
    const personal = run.previous ? run.clock - run.previous.time : null
    const delta = el(
      'p',
      'sprint-record',
      run.record
        ? tr('Personal best', 'رقم قياسي')
        : tr('Best', 'أفضل زمن') + ' ' + timeText(run.best.time),
    )
    if (personal !== null) {
      const gap = el('span', '', signed(personal) + ' s')
      gap.dir = 'ltr'
      delta.append(gap)
    }
    const scores = el('div', 'sprint-result')
    const fact = (value, name) => {
      const cell = el('div', '')
      const v = el('strong', '', value)
      v.dir = 'ltr'
      cell.append(v, el('small', '', name))
      scores.append(cell)
    }
    if (pack.racing) fact(4 - run.medal + '/4', tr('Position', 'المركز'))
    else fact(run.index + '/' + course.gates.length, tr('Gates', 'البوابات'))
    fact(Math.round(run.topSpeed) + ' km/h', tr('Peak speed', 'أعلى سرعة'))
    fact('+' + run.recoveries * 2 + ' s', tr('Resets', 'إعادة الضبط'))
    const progress = el('div', 'sprint-medals')
    course.medals.forEach((time, i) => {
      const text = el('span', run.medal > i ? 'met' : '', medals[i + 1] + ' ')
      const v = el('b', '', time + ' s')
      v.dir = 'ltr'
      text.append(v)
      progress.append(text)
    })
    const actions = el('div', 'finish-actions')
    const rerun = el('button', '', tr('Retry', 'أعد السباق'))
    rerun.onclick = () => g.restartRun(true)
    const watch = el('button', '', tr('Replay', 'إعادة'))
    watch.onclick = () => g.highlights.request(true)
    watch.hidden = !(g.highlights.duration >= 0.66)
    const events = el('button', '', tr('Events', 'الفعاليات'))
    events.onclick = () =>
      menu.element.querySelector('.pause-primary').children[1].click()
    actions.append(rerun, watch, events)
    const lost = timeLoss(run)
    const target = course.medals[run.medal]
    const advice = el('p', 'sprint-next')
    if (lost)
      advice.textContent = tr(
        'Lost ' + lost.gap.toFixed(2) + ' s on the way to gate ' + lost.gate,
        'خسرت ' + lost.gap.toFixed(2) + ' ث في الطريق للبوابة ' + lost.gate,
      )
    else if (target) {
      const gap = (Math.ceil((run.clock - target) * 100) / 100).toFixed(2)
      advice.textContent = tr(
        'Find ' + gap + ' s for ' + medals[run.medal + 1],
        'اختصر ' + gap + ' ث للميدالية ' + medals[run.medal + 1],
      )
    } else
      advice.textContent = tr(
        'Gold pace · beat your personal best',
        'زمن ذهبي · حطّم رقمك القياسي',
      )
    frame.append(h, result, delta, scores, progress)
    const graph = splitsPanel(run.splits, run.previous?.splits, tr)
    if (graph) frame.append(graph)
    frame.append(advice, actions)
    finishExtras(g, tr, frame, {
      id: 'sprint',
      title: place(),
      score: timeText(run.clock),
      rank: run.medal,
    })
    finish.replaceChildren(frame)
    finish.hidden = false
    g.input.touch.resetState?.()
    focusReport(finish, frame)
  }
  function prepare() {
    waiting = false
    course = area()
    if (!enabled || !course) {
      flags?.hide()
      rival.prepare(null)
      pack.prepare(null)
      run = null
      status.hidden = mark.hidden = note.hidden = true
      body.classList.remove('gate-sprint')
      return
    }
    run = new Sprint(course)
    rival.prepare(run)
    pack.prepare(run)
    flags ??= sprintFlags(g)
    body.classList.add('gate-sprint')
    g.lines.line.clear()
    g.lines.hud.hidden = true
    g.lines.panel.hidden = true
  }
  const restart = g.restartRun.bind(g)
  g.restartRun = (a) => {
    if (g.choosing || g.photo.active || g.extreme.destroyed) return
    if (!a) enabled = false
    dismiss()
    restart(a)
    prepare()
    g.applyBodyTuning()
  }
  const change = g.changeRegion.bind(g)
  g.changeRegion = async (...args) => {
    enabled = false
    dismiss()
    prepare()
    return change(...args)
  }
  function fresh(active) {
    if (g.extreme.destroyed) return
    enabled = active
    menu.close()
    g.restartRun(true)
  }
  start.onclick = () => fresh(true)
  leave.onclick = () => fresh(false)
  menu.driveRow.children[0].addEventListener(
    'click',
    () => {
      enabled = false
    },
    true,
  )
  const recover = g.recoverVehicle.bind(g)
  function rescue() {
    if (!run) return recover()
    if (run.done || g.photo.active || g.choosing) return
    run.recover()
    const p = rejoin(run, (x, z) => g.groundAt(x, z))
    run.x = p.x
    run.z = p.z
    g.placeOnCourse(p.x, p.z, p.yaw, 0)
    const car = g.vehicle.body
    car.setTranslation({ x: p.x, y: p.height, z: p.z }, true)
    car.setRotation(p.rotation, true)
    g.syncTransforms(true)
    g.chase.reset(g.curPos, g.curQuat)
    waiting = false
  }
  g.recoverVehicle = rescue
  const onRecover = g.vehicle.onRecover
  g.vehicle.onRecover = (reason) => {
    onRecover(reason)
    if (run?.started && !run.done) waiting = true
  }
  const sync = menu.sync.bind(menu)
  menu.sync = () => {
    sync()
    const course = area()
    card.hidden = !course
    if (!course) return
    g.lines.panel.hidden = !!run
    pack.show()
    chart.paint(run)
    const best = run?.best || bestOf(course)
    const km = (course.length / 1000).toFixed(2)
    // Isolate the Latin units and numeric time from the direction of the
    // area name. Otherwise the browser places the time inside the distance.
    const distance = el('bdi', '', km + ' km')
    distance.dir = 'ltr'
    route.replaceChildren(place() + '   /   ', distance)
    if (best) {
      const time = el('bdi', '', timeText(best.time))
      time.dir = 'ltr'
      route.append('   ·   ', time)
    }
    brief.textContent = tr(
      'Pass between 10 pairs of flags. The clock starts on the throttle. Reset to your last gate for +2 s.',
      'اعبر بين الأعلام في عشر بوابات. يبدأ الوقت عند التسارع. العودة لآخر بوابة تضيف ثانيتين.',
    )
    start.textContent = run
      ? tr('Restart sprint', 'أعد السباق')
      : tr('Start sprint', 'ابدأ السباق')
    start.disabled = leave.disabled = g.extreme.destroyed
    leave.hidden = !run
  }
  const checkRecovery = () => {
    if (waiting && !g.extreme.destroyed) rescue()
  }
  function step(t, x, z, dt) {
    if (!run || run.done || waiting) return
    const input = g.input.vehicle
    const event = run.advance(
      x,
      z,
      dt,
      Math.max(input.throttle, input.brake),
      t.speedKph,
    )
    rival.collect(run)
    if (!event) return
    if (event === 'recover') waiting = true
    else cue(g, event === 'finish')
  }
  let placeNow = 0
  // Submit opponents on the same frame as the player, before either
  // renderer draws. Keep the finish panel in the subsequent HUD pass.
  function stage(dt, opening = false) {
    if (!run) return
    if (g.choosing && !opening) {
      pack.hide()
      rival.hide()
      return
    }
    placeNow = opening ? pack.draw(0, g.renderPos, true) : pack.draw()
    if (placeNow || g.photo.active) rival.hide()
    else rival.draw(run)
    if (!g.photo.active) flags.update(run, dt)
  }
  function draw(dt) {
    if (!run) return
    if (course !== area()) {
      enabled = false
      prepare()
      return
    }
    if (g.choosing || g.photo.active) return
    checkRecovery()
    position.hidden = !placeNow
    if (placeNow) write(position, 'P' + placeNow)
    if (run.done) {
      status.hidden = mark.hidden = note.hidden = true
      summary()
      return
    }
    g.hud.manoeuvre.hidden = true
    status.hidden = mark.hidden = false
    write(gate, run.index + 1 + ' / ' + course.gates.length)
    write(timer, timeText(run.clock))
    const penalty = run.clock - run.lastRecovery < 2.5
    const hasDelta = run.delta !== null
    split.hidden = !hasDelta && !penalty && !run.flash
    const message = penalty ? '+2 s' : hasDelta ? signed(run.delta) : '✓'
    write(split, message)
    split.classList.toggle('late', penalty || (hasDelta && run.delta > 0))
    const q = run.target
    const x = q.x - g.renderPos.x,
      z = q.z - g.renderPos.z
    const metres = Math.hypot(x, z)
    const cam = g.chase.camera
    cam.updateMatrixWorld()
    cam.getWorldDirection(turn)
    pos.set(q.x, g.groundAt(q.x, q.z) + 6.6, q.z).project(cam)
    const width = innerWidth,
      height = innerHeight
    const off = x * turn.x + z * turn.z < 1
    const left = x * turn.z - z * turn.x > 0
    const px = off ? (left ? 0 : width) : (0.5 + 0.5 * pos.x) * width
    const hint =
      !off &&
      Math.abs(q.turn) > 0.31 &&
      metres < clamp(g.vehicle.telemetry.speed * 2.95, 52, 96)
    bend.hidden = !hint
    if (hint) bend.style.transform = q.turn > 0 ? 'none' : 'scaleX(-1)'
    const edge = hint ? 62 : 54
    const bound = clamp(px, edge, width - edge)
    const minY = Math.min(
      136,
      Math.max(height < 345 ? 104 : 116, height * 0.16),
    )
    let maxY = height * 0.53
    // The marker's lower edge must not cover the roof or spoiler when
    // the car pitches down over a crest. Do not read layout every frame.
    if (!g.onboard && Math.abs(bound - width * 0.5) < width * 0.31 + 42) {
      const bike = g.settings.vehicle.body === 'moto'
      for (let i = 0; i < 4; i++) {
        roof.set(
          (i & 1 ? 1 : -1) * (bike ? 0.37 : 0.84),
          bike ? 0.95 : 1.16,
          (i & 2 ? 1 : -1) * (bike ? 1.14 : 2.15),
        )
        roof.applyQuaternion(g.renderQuat).add(g.renderPos).project(cam)
        maxY = Math.min(maxY, (0.5 - 0.5 * roof.y) * height - 11)
      }
    }
    const y = clamp((0.5 - 0.5 * pos.y) * height, minY, Math.max(minY, maxY))
    const heading =
      off || Math.abs(px - bound) > 4 ? (px < width / 2 ? 90 : -90) : 0
    mark.style.transform =
      'translate3d(' +
      Math.round(bound) +
      'px,' +
      Math.round(y) +
      'px,0) translate(-50%,-100%)'
    arrow.style.transform = 'rotate(' + heading + 'deg)'
    mark.classList.toggle('behind', off || run.missed)
    write(dist, Math.round(metres) + ' m')
    note.hidden = run.started && !run.missed
    if (!note.hidden) {
      const tip = pack.racing
        ? tr(
            'Race for gold · Pass through all 10 gates',
            'نافس على الذهبية · اعبر البوابات العشر',
          )
        : rival.available && window.Desert.ghosts()
          ? tr(
              'Race your ghost · ' + timeText(run.previous.time),
              'تسابق مع شبحك · ' + timeText(run.previous.time),
            )
          : tr(
              'Gate sprint · Drive between the orange flags',
              'سباق البوابات · اعبر بين الأعلام البرتقالية',
            )
      write(
        note,
        run.missed
          ? tr(
              'Missed gate · Turn back or reset',
              'فاتتك البوابة · ارجع أو أعد الضبط',
            )
          : tip,
      )
    }
  }
  if (enabled) prepare()
  return {
    step,
    stage,
    draw,
    rival,
    pack,
    get run() {
      return run
    },
    get active() {
      return !!run
    },
  }
}
