import { ExpeditionRun } from './expedition.js'
import { sprintFlags } from './sprint-flags.js'
import { expeditionArt } from './expedition-art.js'
import { record } from './club.js'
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
    finish.classList.remove('sprint-complete')
    finish.replaceChildren(...original)
    run.reset()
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
    const earned = fail ? null : record(run, g.settings.vehicle.body)
    const frame = document.createElement('div')
    const title =
      fail === 'fuel'
        ? tr('Out of fuel', 'نفد الوقود')
        : fail
          ? tr('Storm caught you', 'لحقت بك العاصفة')
          : name
    const badge = [
      tr('Retry', 'أعد المحاولة'),
      tr('Bronze', 'برونزية'),
      tr('Silver', 'فضية'),
      tr('Gold', 'ذهبية'),
    ][run.medal]
    frame.className = 'finish-body'
    frame.innerHTML =
      '<div class="sprint-heading">' +
      title +
      '</div><div class="sprint-time"><strong dir="ltr">' +
      (fail
        ? Math.max(0, Math.round(run.s)) + ' m'
        : run.result.toFixed(2) + ' s') +
      '</strong><b data-medal="' +
      run.medal +
      '">' +
      badge +
      '</b></div><p class="sprint-record">' +
      (fail
        ? tr(course.tip, course.hint)
        : (earned.best ? tr('New best', 'أفضل وقت') + '  ·  ' : '') +
          '+' +
          earned.credits +
          ' CR   /   +' +
          earned.xp +
          ' XP') +
      '</p><p class="sprint-next" dir="ltr">' +
      tr('Time', 'الوقت') +
      ' ' +
      run.elapsed.toFixed(2) +
      ' s   ·   ' +
      tr('Resets', 'الاستعادة') +
      ' +' +
      run.penalty +
      ' s' +
      (course.id === 'festival'
        ? '   ·   ' +
          tr('Style', 'استعراض') +
          ' −' +
          run.bonus.toFixed(2) +
          ' s'
        : '') +
      '</p><div class="finish-actions"></div>'
    if (earned && !earned.saved)
      frame.querySelector('.sprint-next').textContent = tr(
        'Local storage is unavailable.',
        'التخزين المحلي غير متاح.',
      )
    function action(label, call) {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.textContent = label
      btn.onclick = call
      frame.lastElementChild.append(btn)
    }
    action(tr('Retry', 'أعد المحاولة'), () => g.restartRun(true))
    if (g.highlights?.duration > 0.66)
      action(tr('Replay', 'إعادة'), () => g.highlights.request(true))
    action(tr('Events', 'الفعاليات'), () =>
      menu.element.querySelector('.pause-primary').children[1].click(),
    )
    finish.classList.add('sprint-complete')
    finish.replaceChildren(frame)
    finish.hidden = false
    hud.hidden = note.hidden = true
    frame.querySelector('button').focus({ preventScroll: true })
    if (earned) window.shamalPC?.award('EXPEDITION_' + course.id.toUpperCase())
  }
  function tick(dt, input) {
    if (g.choosing || g.photo.active || g.paused || run.done) return
    const p = g.curPos
    const recover = pending
      ? run.rescue()
      : run.update(p.x, p.z, g.vehicle.telemetry, input, dt)
    pending = false
    if (recover) warp(recover)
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
      const message =
        run.nudge > 0
          ? run.notice === 'fuel'
            ? tr('Refuel +23%', 'وقود إضافي ٢٣٪')
            : run.notice === 'reset'
              ? tr('Recovery +3 s', 'الاستعادة +٣ ث')
              : tr('Gate cleared', 'اجتزت البوابة')
          : name + ' · ' + tr(course.tip, course.hint)
      if (note.textContent !== message) note.textContent = message
    }
  }
  return { run, tick }
}
