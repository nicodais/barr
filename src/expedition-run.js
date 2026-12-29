import { element, rankName, sessionReport } from './series.js'
import { timeText } from './sprint.js'
import { ExpeditionRun } from './expedition.js'
import { sprintFlags } from './sprint-flags.js'
import { expeditionArt } from './expedition-art.js'
import { record, career } from './club.js'
import { sectors, signed, splitsPanel } from './splits.js'
import { cue } from './gate-sprint.js'
export function expeditionRace(g, course, mobile, tr) {
  const run = new ExpeditionRun(course),
    menu = g.menu,
    finish = g.finish.element
  const flags = sprintFlags(g)
  const art = expeditionArt(g, course, mobile)
  const original = Array.from(finish.childNodes)
  const name = tr(course.en, course.ar)
  const hud = document.createElement('div')
  hud.className = 'sprint-status trail-nav'
  hud.innerHTML =
    '<span><b></b><strong></strong></span><span><i>↑</i><em></em><small></small></span>'
  const nodes = [...hud.querySelectorAll('b,strong,i,em,small')]
  const note = document.createElement('div')
  note.className = 'sprint-toast trail-brief'
  document.getElementById('ui').append(note)
  g.hud.manoeuvre.after(hud)
  document.body.classList.add('expedition-on')
  const row = document.createElement('div')
  row.className = 'sprint-pause'
  row.innerHTML =
    '<strong>' + name + '</strong><p>' + tr(course.tip, course.hint) + '</p>'
  const best = () => career.times[course.key || course.id]?.[0]
  const pace = element('p', 'expedition-pace')
  const targets = element('div', 'sprint-medals')
  const gold = course.gold
  for (const [label, seconds] of [
    [tr('Bronze', 'برونزية'), 0],
    [tr('Silver', 'فضية'), gold * 1.26],
    [tr('Gold', 'ذهبية'), gold],
  ]) {
    const item = element('span', '', label + ' ')
    item.append(
      element(
        'bdi',
        '',
        seconds ? seconds.toFixed(2) + ' s' : tr('Finish', 'أكمل'),
      ),
    )
    targets.append(item)
  }
  function briefing() {
    const record = best()
    pace.textContent =
      tr('Reset +3 s', 'الاستعادة +٣ ث') +
      (record
        ? '   ·   ' + tr('Best ', 'الأفضل ') + record.time.toFixed(2) + ' s'
        : '')
    note.classList.remove('ahead', 'behind')
  }
  row.classList.add('challenge-info')
  row.append(targets, pace)
  briefing()
  menu.driveRow.parentElement.before(row)
  const sync = menu.sync.bind(menu)
  menu.sync = () => {
    sync()
    menu.regionRow.parentElement.hidden = true
    menu.driveRow.children[0].textContent = tr('Restart event', 'إعادة التحدي')
    menu.driveRow.children[1].hidden = true
    menu.extremeButton.closest('.extreme-option').hidden = true
  }
  const reset = g.restartRun.bind(g)
  let pending = false,
    last = 0
  function warp(p) {
    const a = course.point(run.s - 2),
      b = course.point(run.s + 2)
    g.placeOnCourse(p.x, p.z, p.yaw, 0)
    // Align alongside the slope before physics resumes, including a manual
    // recovery halfway up Moreeb. Prevent the rear bumper striking first.
    const theta =
      -Math.atan2(
        g.groundAt(b.x, b.z) - g.groundAt(a.x, a.z),
        Math.hypot(b.x - a.x, b.z - a.z),
      ) * 0.5
    const v = g.vehicle.body
    const s = Math.sin(p.yaw * 0.5),
      c = Math.cos(p.yaw * 0.5),
      u = Math.sin(theta),
      w = Math.cos(theta)
    v.setRotation({ x: c * u, y: s * w, z: -s * u, w: c * w }, true)
    v.setTranslation(
      { x: p.x, y: g.groundAt(p.x, p.z) + 1.29 / Math.cos(theta * 2), z: p.z },
      true,
    )
    g.syncTransforms(true)
    g.chase.reset(g.curPos, g.curQuat)
  }
  g.restartRun = () => {
    if (g.photo.active || g.choosing) return
    finish.hidden = true
    finish.classList.remove('sprint-complete', 'rally-complete')
    finish.replaceChildren(...original)
    run.reset()
    briefing()
    pending = false
    last = 0
    reset(true)
    hud.hidden = false
  }
  g.recoverVehicle = () => {
    if (!run.done && !g.photo.active && !g.choosing) warp(run.rescue())
  }
  const old = g.vehicle.onRecover
  g.vehicle.onRecover = (reason) => {
    old?.(reason)
    pending = true
  }
  g.respawnTowardCentre = () => {
    pending = true
  }
  function results() {
    const fail = run.fail
    const previous = best()
    const earned = fail ? null : record(run, g.settings.vehicle.body)
    const { medal } = run
    const facts = [
      [timeText(run.elapsed), tr('Driving', 'القيادة')],
      ['+' + run.penalty + ' s', tr('Resets', 'الاستعادة')],
      course.id === 'festival'
        ? [
            (run.bonus ? '−' : '') + run.bonus.toFixed(2) + ' s',
            tr('Style', 'استعراض'),
          ]
        : course.id === 'quarter'
          ? [Math.ceil(run.fuel) + '%', tr('Fuel', 'الوقود')]
          : [run.index + '/' + course.n, tr('Gates', 'البوابات')],
    ]
    const title = tr('Expedition', 'الرحلة') + '   /   ' + name
    const score = fail
      ? Math.max(0, Math.round(run.s)) + ' m'
      : timeText(run.result)
    const gap = previous
      ? '   \u2066' + signed(run.result - previous.time) + '\u2069'
      : ''
    let recordText =
      fail === 'fuel'
        ? tr('Out of fuel', 'نفد الوقود')
        : fail
          ? tr('Storm caught you', 'لحقت بك العاصفة')
          : earned.best
            ? tr('Personal best', 'أفضل وقت') + gap
            : tr('Best ', 'الأفضل ') + timeText(previous.time) + gap
    let tip = tr(course.tip, course.hint)
    if (!fail) {
      cue(g, true)
      if (medal < 3) {
        const target = medal === 1 ? course.gold * 1.26 : course.gold
        const seconds = (Math.ceil((run.result - target) * 100) / 100).toFixed(
          2,
        )
        tip =
          tr('Find ', 'اختصر ') +
          seconds +
          tr(' s for ', ' ث لنيل ') +
          rankName(medal + 1, tr)
      } else if (previous?.splits?.length === run.splits.length) {
        // Find the sector with the largest loss, not the worst cumulative split.
        const loss = sectors(run.splits, previous.splits).map((x) => x.delta)
        const worst = Math.max(...loss)
        if (worst > 0.03)
          tip =
            tr('Time to gain at gate ', 'وقت للتعويض عند البوابة ') +
            (loss.indexOf(worst) + 1) +
            '   ·   ' +
            worst.toFixed(2) +
            ' s'
      }
    }
    sessionReport(g, tr, {
      id: 'expedition',
      rank: medal,
      title,
      score,
      record: recordText,
      facts,
      tip,
      earnings: earned,
      medal: fail ? tr('Retry', 'أعد المحاولة') : rankName(medal, tr),
      graph: fail ? null : splitsPanel(run.splits, previous?.splits, tr),
    })
    hud.hidden = note.hidden = true
    if (earned) window.shamalPC?.award('EXPEDITION_' + course.id.toUpperCase())
  }
  function tick(dt, input) {
    if (g.choosing || g.photo.active || g.paused || run.done) return
    const p = g.curPos
    const gate = run.index
    const recover = pending
      ? run.rescue()
      : run.update(p.x, p.z, g.vehicle.telemetry, input, dt)
    pending = false
    if (recover) warp(recover)
    if (!run.done && run.index !== gate) cue(g, false)
    flags.update(run, dt)
    art?.update(dt, run.elapsed, run.s, run.wall)
    if (run.done) {
      results()
      return
    }
    const target = run.target
    const dx = target.x - p.x,
      dz = target.z - p.z
    const steer = Math.atan2(dx, dz) - Math.atan2(g.forward.x, g.forward.z)
    nodes[2].style.transform = 'rotate(' + -steer + 'rad)'
    const label = (i, str) => {
      if (nodes[i].textContent !== str) nodes[i].textContent = str
    }
    label(0, run.index + 1 + '/' + course.n)
    label(1, run.result.toFixed(1) + ' s')
    label(3, Math.round(Math.hypot(dx, dz)) + ' m')
    const extra =
      course.id === 'quarter'
        ? '⛽ ' + Math.ceil(run.fuel) + '%'
        : course.id === 'storm'
          ? '☁ ' + Math.max(0, Math.round(run.s - run.wall)) + ' m'
          : course.id === 'festival'
            ? '−' + run.bonus.toFixed(1) + ' s'
            : course.id === 'moreeb'
              ? '↑ ' + Math.max(0, Math.round(p.y - 35)) + ' m'
              : Math.round(g.vehicle.telemetry.speedKph) + ' km/h'
    label(4, extra)
    const warning =
      run.fuel < 20 || (course.id === 'storm' && run.s - run.wall < 50)
    if (!!last !== warning) hud.classList.toggle('danger', warning)
    last = warning
    note.hidden = run.started && run.nudge <= 0
    if (!note.hidden) {
      // Compare cumulative times so winning back a sector visibly
      // closes the gap. Fuel and recovery messages take precedence.
      const splits = best()?.splits
      const compare =
        run.nudge > 0 && run.notice === 'gate' && splits?.length === course.n
      const gap = compare ? run.splits.at(-1) - splits[run.index - 1] : 0
      note.classList.toggle('ahead', gap < -0.005)
      note.classList.toggle('behind', gap > 0.005)
      const message = compare
        ? tr('vs best ', 'مقابل الأفضل ') + '\u2066' + signed(gap) + '\u2069'
        : run.nudge > 0
          ? run.notice === 'fuel'
            ? tr('Refuel +23%', 'وقود إضافي ٢٣٪')
            : run.notice === 'reset'
              ? tr('Recovery +3 s', 'الاستعادة +٣ ث')
              : tr('Gate cleared', 'اجتزت البوابة')
          : name + ' · ' + tr(course.tip, course.hint)
      if (note.textContent !== message) note.textContent = message
    }
  }
  return { run, tick, title: name }
}
