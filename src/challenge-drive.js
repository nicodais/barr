import { signed, splitsPanel } from './splits.js'
import { TrailHunt, survey } from './challenges.js'
import { element, sessionReport, rankName } from './series.js'
import { trailArt } from './trail-art.js'
import { cue } from './gate-sprint.js'
import { timeText } from './sprint.js'
import { Vector3 } from 'three/webgpu'

export function challengeDrive(g, id, places, tr) {
  if (id !== 'roam' || g.karak) return
  const region = g.settings.region
  if (!Object.hasOwn(places, region)) return
  const title = tr('Trail Hunt', 'صيد العلامات')
  const place = tr(...places[region])
  const brief = tr(
    'Find all six flags in any order. Cut inside the white stakes for −2 s. Reset returns to the last flag for +2 s.',
    'اجمع الأعلام الستة بأي ترتيب. مرّ داخل الأوتاد البيضاء لخصم ثانيتين. الاستعادة تعيدك إلى العلم السابق وتزيد ثانيتين.',
  )
  const intro = tr(
    'Six flags · Any order · Aim for the centre',
    'ستة أعلام · أي ترتيب · صوب نحو الوسط',
  )
  const spots = survey(
    region,
    (x, z) => g.groundAt(x, z),
    window.Desert.huntVariant,
  )
  const art = trailArt(g, spots.gold ? [...spots, spots.gold] : spots)
  const menu = g.menu
  const pause = element('section', 'sprint-pause challenge-info')
  const PB = element('p')
  const targets = element('div', 'sprint-medals')
  pause.append(
    element('strong', '', title + '   /   ' + place),
    element('p', '', brief),
    targets,
    PB,
  )
  menu.driveRow.parentElement.before(pause)
  const hud = element('div', 'sprint-status challenge-status')
  hud.dir = 'ltr'
  const main = element('strong', 'sprint-index'),
    clock = element('span', 'challenge-time')
  const arrow = element('i', 'hunt-needle', '↑'),
    detail = element('b', 'challenge-detail')
  const bottom = element('div', 'challenge-lower')
  const bar = element('i', 'challenge-meter')
  hud.append(main, clock)
  hud.append(arrow)
  hud.append(detail, bottom, bar)
  g.hud.manoeuvre.after(hud)
  const prompt = element('div', 'sprint-toast challenge-intro', intro)
  const pin = element('div', 'hunt-pin')
  pin.hidden = true
  const ui = document.getElementById('ui')
  ui.append(prompt)
  ui.append(pin)
  const projection = new Vector3(),
    heading = new Vector3()
  const body = document.body
  body.classList.add('challenge-on', 'hunt-on')
  const line = g.skillLine
  let run
  function reset() {
    run = new TrailHunt(region, spots)
    hud.hidden = false
    pin.hidden = true
    prompt.textContent = spots.gold
      ? tr('6 flags · Optional gold −5 s', '٦ أعلام · الذهبي اختياري −٥ ث')
      : intro
    prompt.hidden = false
    hud.classList.remove('urgent', 'catching')
    g.finish.element.hidden = true
    g.input.touch.resetState?.()
    g.highlights?.reset()
    line.clear()
    line.x = NaN
    targets.replaceChildren()
    for (const [i, value] of run.limits.entries()) {
      const v = element('span', '', rankName(i + 1, tr) + ' ')
      v.append(
        element(
          'bdi',
          '',
          Number.isFinite(value) ? timeText(value) : tr('Finish', 'أكمل'),
        ),
      )
      targets.append(v)
    }
    PB.textContent =
      tr('Personal best   ', 'أفضل نتيجة   ') +
      (run.previous ? timeText(run.previous) : '—')
  }
  const restart = g.restartRun.bind(g)
  g.restartRun = () => {
    if (g.choosing || g.photo.active || g.extreme.destroyed) return
    restart(false)
    reset()
  }
  const previous = g.vehicle.onRecover
  g.vehicle.onRecover = (reason) => {
    previous?.(reason)
    run.resetCar()
  }
  // A manual reset must get off a blocked slope or out from behind a
  // prop. Place the car at a flag it actually drove through, facing the
  // outstanding target. Never move it forward for a missed flag.
  g.recoverVehicle = (reason) => {
    if (run.done || g.choosing || g.photo.active) return
    const { x, z, yaw } = run.restartPoint()
    if (reason === 'tow') {
      // The clock already ran during the tow. Don't charge a manual reset.
      run.last = run.pending = null
      run.struggling = 0
    } else run.resetCar()
    g.placeOnCourse(x, z, yaw, 0)
  }
  const sync = menu.sync.bind(menu)
  menu.sync = () => {
    sync()
    menu.regionRow.parentElement.hidden = true
    menu.driveRow.children[0].textContent = tr(
      'Restart challenge',
      'إعادة التحدي',
    )
    menu.driveRow.children[1].hidden = true
    menu.extremeButton.closest('.extreme-option').hidden = true
    g.lines.panel.hidden = true
  }
  const hints = {
    reset: tr('Recovery  +2 s', 'استعادة  +٢ ث'),
    gold: tr('Gold detour  −5 s', 'العلم الذهبي −٥ ث'),
    found: tr('Flag found', 'التقطت العلم'),
    precision: tr('Bullseye  −2 s', 'إصابة دقيقة  −٢ ث'),
  }
  function write(slot, text) {
    if (slot.textContent !== text) slot.textContent = text
  }
  function navigate() {
    arrow.style.transform = 'rotate(' + (-run.bearing).toFixed(3) + 'rad)'
    const p = spots[run.target],
      camera = g.chase.camera
    camera.updateMatrixWorld()
    projection.set(p.x, p.y + 9.7, p.z).project(camera)
    const visible =
      projection.z > -1 &&
      projection.z < 1 &&
      Math.abs(projection.x) < 0.9 &&
      projection.y > -0.35 &&
      projection.y < (innerHeight < 490 ? 0.39 : 0.56) &&
      run.distance > 24
    pin.hidden = !visible
    if (visible) {
      pin.style.left = (50 + projection.x * 50).toFixed(2) + '%'
      pin.style.top = (50 - projection.y * 50).toFixed(2) + '%'
    }
    write(main, run.index + ' / ' + spots.length)
    write(clock, timeText(run.result))
    write(detail, Math.round(run.distance) + ' m')
    const rival = run.reference[run.index - 1]
    const delta = run.splits[run.index - 1] - rival
    const gap = rival ? signed(delta) : ''
    write(
      bottom,
      run.struggling > 2.5
        ? tr('Stuck? Reset  +2 s', 'عالق؟ استعادة  +٢ ث')
        : run.flash > 0
          ? hints[run.message]
          : run.distance < 20
            ? tr('Aim for the centre', 'صوب نحو الوسط')
            : rival
              ? tr('vs best ', 'مقابل الأفضل ') + gap
              : run.bonus
                ? tr('Precision', 'دقة') + '  −' + run.bonus + ' s'
                : tr('Inside 7 m   −2 s', 'ضمن ٧ م   −٢ ث'),
    )
    bar.style.transform = 'scaleX(' + run.index / spots.length + ')'
  }
  function results() {
    hud.hidden = prompt.hidden = pin.hidden = true
    cue(g, true)
    const medal = run.medal
    const target =
      medal < 3
        ? tr('Next target', 'الهدف التالي') +
          ' · ' +
          rankName(medal + 1, tr) +
          '  ' +
          timeText(run.limits[medal])
        : tr('Gold · Race your best', 'ذهبية · حطّم رقمك')
    let advice = target
    if (run.precise < spots.length) {
      const gain = (spots.length - run.precise) * 2
      advice +=
        '   ·   ' +
        tr('Save ', 'وفّر ') +
        gain +
        tr(' s by hitting every centre', ' ث بإصابة الوسط دائماً')
    }
    const record = !run.saved
      ? tr('This session only', 'لهذه الجلسة فقط')
      : run.record
        ? tr('New personal best', 'أفضل نتيجة جديدة')
        : run.previous
          ? tr('Best ', 'الأفضل ') + timeText(run.previous)
          : tr('All six flags found', 'جمعت الأعلام الستة')
    const stats = [
      [timeText(run.elapsed), tr('Time', 'الوقت')],
      [(run.bonus ? '−' : '') + run.bonus + ' s', tr('Precision', 'الدقة')],
      ['+' + run.resets * 2 + ' s', tr('Resets', 'الاستعادة')],
    ]
    sessionReport(g, tr, {
      id,
      rank: medal,
      title: title + '   /   ' + place,
      score: timeText(run.result),
      record,
      tip: advice,
      facts: stats,
      graph: splitsPanel(run.splits, run.reference, tr, { hunt: true }),
    })
  }
  function step(dt, input) {
    if (
      g.choosing ||
      g.paused ||
      g.photo.active ||
      run.done ||
      g.highlights.active
    )
      return false
    const t = g.vehicle.telemetry
    if (g.extreme.destroyed) {
      run.tow(dt, input, t)
      return false
    }
    const found = run.found
    heading.set(0, 0, 1).applyQuaternion(g.curQuat)
    run.update(dt, input, t, g.curPos, Math.atan2(heading.x, heading.z))
    if (run.found !== found && !run.done) cue(g, false)
    return run.done
  }
  function draw(dt) {
    if (
      g.choosing ||
      g.paused ||
      g.photo.active ||
      g.highlights.active ||
      !g.finish.element.hidden
    )
      return
    art?.update(run, dt)
    if (run.done) {
      results()
      return
    }
    navigate()
    prompt.hidden = run.started
  }
  reset()
  const playback = {
    found: 0,
    has(i) {
      return !!(this.found & (1 << i))
    },
  }
  function showFlags(mask, time) {
    if (!art) return
    if (mask == null) {
      art.update(run, 1)
      return
    }
    playback.found = mask
    playback.done =
      (mask & ((1 << spots.length) - 1)) === (1 << spots.length) - 1
    art.update(playback, 1, time)
  }
  return {
    id,
    step,
    draw,
    title,
    showFlags,
    get run() {
      return run
    },
    markers: art?.group,
  }
}
