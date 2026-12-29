import { chainsPanel, signed, splitsPanel } from './splits.js'
import { StyleRush, TrailHunt, survey } from './challenges.js'
import { element, sessionReport, rankName } from './series.js'
import { trailArt } from './trail-art.js'
import { cue } from './gate-sprint.js'
import { timeText } from './sprint.js'
import { Vector3 } from 'three/webgpu'

export function challengeDrive(g, id, places, tr) {
  if (!id || g.lap || g.karak || g.expedition) return
  const region = g.settings.region
  if (!Object.hasOwn(places, region)) return
  const hunt = id === 'roam'
  const title = hunt
    ? tr('Trail Hunt', 'صيد العلامات')
    : tr('Style Rush', 'تحدي المهارات')
  const place = tr(...places[region])
  const brief = hunt
    ? tr(
        'Find all six flags in any order. Cut inside the white stakes for −2 s. Reset returns to the last flag for +2 s.',
        'اجمع الأعلام الستة بأي ترتيب. مرّ داخل الأوتاد البيضاء لخصم ثانيتين. الاستعادة تعيدك إلى العلم السابق وتزيد ثانيتين.',
      )
    : tr(
        'Link tricks in 60 s. Coast to bank, or brake straight for 0.4 s to bank early. Your first jump, drift and side slope each add 3 s. At zero, bank within 5 s.',
        'اربط حركاتك خلال ٦٠ ث. خفف السرعة أو اكبح وأنت مستقيم ٠٫٤ ث لحفظ النقاط. أول قفزة وانزلاق وميل جانبي تضيف ٣ ث لكل حركة. عند الصفر لديك ٥ ث للحفظ.',
      )
  const intro = hunt
    ? tr(
        'Six flags · Any order · Aim for the centre',
        'ستة أعلام · أي ترتيب · صوب نحو الوسط',
      )
    : tr(
        '60 s · Link tricks · Brake straight to bank',
        '٦٠ ث · اربط الحركات ثم اكبح بخط مستقيم لحفظ النقاط',
      )
  const spots = hunt ? survey(region, (x, z) => g.groundAt(x, z)) : null
  const art = hunt ? trailArt(g, spots) : null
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
  if (hunt) hud.append(arrow)
  hud.append(detail, bottom, bar)
  g.hud.manoeuvre.after(hud)
  const prompt = element('div', 'sprint-toast challenge-intro', intro)
  const pin = element('div', 'hunt-pin')
  pin.hidden = true
  const ui = document.getElementById('ui')
  ui.append(prompt)
  if (hunt) ui.append(pin)
  const projection = new Vector3(),
    heading = new Vector3()
  const body = document.body
  body.classList.add('challenge-on', hunt ? 'hunt-on' : 'rush-on')
  const showValue = (n) => (hunt ? timeText(n) : n + ' ' + tr('pts', 'نقطة'))
  const line = g.skillLine
  let run
  function reset() {
    run = hunt ? new TrailHunt(region, spots) : new StyleRush(region)
    hud.hidden = false
    pin.hidden = true
    prompt.textContent = intro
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
          Number.isFinite(value) ? showValue(value) : tr('Finish', 'أكمل'),
        ),
      )
      targets.append(v)
    }
    PB.textContent =
      tr('Personal best   ', 'أفضل نتيجة   ') +
      (run.previous ? showValue(run.previous) : '—')
  }
  const restart = g.restartRun.bind(g)
  g.restartRun = () => {
    if (g.choosing || g.photo.active || g.extreme.destroyed) return
    restart(!hunt)
    reset()
  }
  const previous = g.vehicle.onRecover
  g.vehicle.onRecover = (reason) => {
    previous?.(reason)
    if (hunt) run.resetCar()
  }
  // A manual reset must get off a blocked slope or out from behind a
  // prop. Place the car at a flag it actually drove through, facing the
  // outstanding target. Never move it forward for a missed flag.
  if (hunt)
    g.recoverVehicle = () => {
      if (run.done || g.choosing || g.photo.active) return
      const { x, z, yaw } = run.restartPoint()
      run.resetCar()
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
  const names = {
    air: tr('Jump', 'قفزة'),
    landings: tr('Landed', 'هبوط'),
    drift: tr('Drift', 'انزلاق'),
    switches: tr('Switchback', 'عكس'),
    carve: tr('Carve', 'ميل'),
    speed: tr('Speed', 'سرعة'),
    dive: tr('Dive', 'نزول'),
  }
  const hints = {
    reset: tr('Recovery  +2 s', 'استعادة  +٢ ث'),
    found: tr('Flag found', 'التقطت العلم'),
    precision: tr('Bullseye  −2 s', 'إصابة دقيقة  −٢ ث'),
    bank: tr('Banked', 'حفظت'),
    bonus: tr('New move', 'حركة جديدة'),
    lost: tr('Chain lost', 'خسرت السلسلة'),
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
  function style() {
    const seconds = run.extra ? run.deadline + 5 - run.elapsed : run.left
    write(clock, Math.max(0, seconds).toFixed(1) + ' s')
    write(main, String(run.result))
    write(detail, line.points ? '×' + line.multiplier : 'PTS')
    const live = line.points
    const target = run.limits.find((n) => n > run.result)
    const text =
      run.brakeHold > 0
        ? tr('Keep braking', 'واصل الكبح') + '  +' + live
        : run.holdingBrake && live
          ? tr('Straighten up', 'عد إلى الاستقامة') + '  +' + live
          : run.extra
            ? tr('Brake now', 'اكبح الآن') + '  +' + live
            : live
              ? (line.progress < 0.72
                  ? tr('Brake to bank', 'اكبح للحفظ')
                  : names[line.label] || '') +
                '  +' +
                live
              : run.flash > 0
                ? hints[run.message] +
                  (run.message === 'bank'
                    ? '  +' + run.amount
                    : run.message === 'bonus'
                      ? '  +' + run.gained + ' s'
                      : '')
                : target
                  ? tr('Target ', 'الهدف ') + target
                  : tr('Gold · Push for a record', 'ذهبية · حطم الرقم')
    write(bottom, text)
    hud.classList.toggle('urgent', seconds <= 10)
    hud.classList.toggle(
      'catching',
      !!live && (run.brakeHold > 0 || line.progress < 0.8),
    )
    bar.style.transform =
      'scaleX(' +
      (run.brakeHold > 0
        ? run.brakeHold / 0.38
        : live
          ? line.progress
          : run.left / run.deadline
      ).toFixed(3) +
      ')'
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
          showValue(run.limits[medal])
        : tr('Gold · Race your best', 'ذهبية · حطّم رقمك')
    let advice = target
    if (hunt && run.precise < spots.length) {
      const gain = (spots.length - run.precise) * 2
      advice +=
        '   ·   ' +
        tr('Save ', 'وفّر ') +
        gain +
        tr(' s by hitting every centre', ' ث بإصابة الوسط دائماً')
    } else if (!hunt && run.lost > run.result * 0.3) {
      advice +=
        '   ·   ' +
        tr(
          'Straighten up and brake to secure your points',
          'عد إلى الاستقامة واكبح لحفظ نقاطك',
        )
    } else if (!hunt && run.bonus < 9) {
      const key = Object.keys(run.highs).find((key) => !run.feats.has(key))
      advice += '   ·   ' + names[key] + tr(' for +3 s', ' لكسب ٣ ث')
    }
    const record = !run.saved
      ? tr('This session only', 'لهذه الجلسة فقط')
      : run.record
        ? tr('New personal best', 'أفضل نتيجة جديدة')
        : run.previous
          ? tr('Best ', 'الأفضل ') + showValue(run.previous)
          : tr('Drive clean to bank points', 'حافظ على توازنك لحفظ النقاط')
    const stats = hunt
      ? [
          [timeText(run.elapsed), tr('Time', 'الوقت')],
          [(run.bonus ? '−' : '') + run.bonus + ' s', tr('Precision', 'الدقة')],
          ['+' + run.resets * 2 + ' s', tr('Resets', 'الاستعادة')],
        ]
      : [
          [run.longest, tr('Best chain', 'أفضل سلسلة')],
          ['+' + run.bonus + ' s', tr('Extra time', 'وقت إضافي')],
          [run.lost, tr('Lost', 'خسارة')],
        ]
    sessionReport(g, tr, {
      id,
      rank: medal,
      title: title + '   /   ' + place,
      score: showValue(run.result),
      record,
      tip: advice,
      facts: stats,
      graph: hunt
        ? splitsPanel(run.splits, run.reference, tr, { hunt: true })
        : chainsPanel(run, tr, names),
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
    if (hunt) {
      const found = run.found
      heading.set(0, 0, 1).applyQuaternion(g.curQuat)
      run.update(dt, input, t, g.curPos, Math.atan2(heading.x, heading.z))
      if (run.found !== found && !run.done) cue(g, false)
    } else run.update(dt, input, t, line)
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
    if (hunt) navigate()
    else style()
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
    playback.done = mask === (1 << spots.length) - 1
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
    event: (e) => run.event?.(e),
  }
}
