import { damageIcon } from './damage-icon.js'
import * as T from 'three/webgpu'
import { DeliveryRun, radius, distance } from './delivery.js'
import { KarakDuel, saveShift, highScore } from './karak-challenge.js'
import { signal, causeName } from './karak-feedback.js'
import { glass } from './karak-glass.js'
import { results } from './karak-card.js'
import { prize } from './series.js'
import { tr } from './experience.js'

// Two shared, unlit meshes. Reseat the 30 m delivery ring only when
// its destination changes. The chevron always faces the chase camera.
function marker(g) {
  const material = new T.MeshBasicMaterial({
    color: 0xffb02c,
    side: T.DoubleSide,
    fog: false,
  })
  const geo = new T.BufferGeometry()
  const v = new T.BufferAttribute(new Float32Array(64 * 4 * 3), 3)
  geo.setAttribute('position', v)
  const indices = []
  for (let k = 0; k < 256; k += 4)
    indices.push(k, k + 1, k + 2, k, k + 2, k + 3)
  geo.setIndex(indices)
  const ring = new T.Mesh(geo, material)
  const arrow = new T.BufferGeometry()
  arrow.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [-2, 1, 0, 0, 0, 0, 2, 1, 0, 2, 0, 0, 0, -1, 0, -2, 0, 0],
      3,
    ),
  )
  arrow.setIndex([0, 1, 5, 5, 1, 4, 1, 2, 3, 1, 3, 4])
  const beacon = new T.Mesh(arrow, material)
  g.rig.scene.add(ring, beacon)
  let previous
  return (run) => {
    ring.visible = beacon.visible =
      !run.towing && (run.status === 'running' || run.status === 'ready')
    if (!ring.visible) return
    const p = run.target
    if (p !== previous) {
      previous = p
      material.color.setHex(p.cafe ? 0x43ffde : 0xffb02c)
      for (let k = 0; k < 64; k++) {
        for (let j = 0; j < 2; j++) {
          const a = ((k + j * 0.84) * Math.PI) / 32
          const x = p.x + radius * Math.sin(a),
            z = p.z + radius * Math.cos(a),
            y = g.groundAt(x, z)
          v.setXYZ(4 * k + j, x, y - 0.32, z)
          v.setXYZ(4 * k + 3 - j, x, y + 0.52, z)
        }
      }
      v.needsUpdate = true
      geo.computeBoundingSphere()
      beacon.position.set(p.x, g.groundAt(p.x, p.z) + 6, p.z)
    }
    beacon.quaternion.copy(g.chase.camera.quaternion)
    const d = distance(g.curPos, p)
    beacon.scale.setScalar(Math.max(0.85, Math.min(5, d * 0.018)))
  }
}

export function deliveryMode(g, dispatch) {
  const region = 'delivery'
  const body = document.body
  body.classList.add('karak-mode', 'delivery-mode')
  const mast = document.createElement('section')
  mast.className = 'delivery-hud'
  mast.dir = 'ltr'
  mast.innerHTML = `<div class="shift-stats">
    <canvas width="192" height="208"></canvas>
    <div class="tea-state"><b class="fill"></b><small class="tilt"></small><i></i></div>
    <div><b class="earnings"></b><small class="count" dir="auto"></small></div>
    <div><b class="time"></b><small class="speed"></small></div>
    <div class="car-state"><b class="health"></b></div>
    </div><div class="shift-nav"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 1 30 23 18 19 18 31H14V19L2 23Z" fill="currentColor"/></svg>
    <b class="metres" dir="auto"></b><strong dir="auto"></strong>
    <span class="fare"><span class="stop-cut" dir="auto"></span><span class="stop-price" dir="auto"></span></span>
    <i></i></div>
    <button type="button" class="next-order" dir="auto" hidden></button>
    <div class="shift-note" role="status" dir="auto"></div>`
  document.getElementById('ui').append(mast)
  const ui = {}
  for (const name of [
    'fill',
    'tilt',
    'earnings',
    'count',
    'time',
    'speed',
    'health',
    'metres',
    'stop-cut',
    'stop-price',
    'next-order',
    'shift-note',
  ])
    ui[name] = mast.querySelector('.' + name)
  const icon = damageIcon(mast.querySelector('.car-state'), tr)
  const arrow = mast.querySelector('.shift-nav svg'),
    label = mast.querySelector('strong'),
    bar = mast.querySelector('.shift-nav i'),
    nav = mast.querySelector('.shift-nav'),
    warning = mast.querySelector('.tea-state i')
  const cup = mast.querySelector('canvas').getContext('2d')
  const mark = marker(g)
  const write = (el, s) => {
    if (el.textContent !== s) el.textContent = s
  }
  const aed = tr(' AED', ' د.إ')
  const duel = new KarakDuel(window.Desert.rival ?? null)
  const finish = g.finish.element
  const card = results(finish, () => {
    if (finish.hidden) return
    g.input.touch.resetState?.()
    g.restartRun(true)
  })
  const menu = g.menu,
    sync = menu.sync.bind(menu)
  menu.regionRow.parentElement.hidden = true
  menu.extremeButton.closest('.extreme-option').hidden = true
  menu.sync = () => {
    sync()
    menu.driveRow.children[0].textContent = tr('Restart shift', 'أعد الجولة')
    menu.driveRow.children[1].hidden = true
  }
  let best = highScore(region, dispatch),
    run,
    last,
    elapsed,
    blocked = true,
    settle,
    drawAt,
    prevEvent,
    warned,
    ended
  function change() {
    if (!blocked && !g.paused && !ended && !run.order) {
      run.choose()
      paint()
    }
  }
  ui['next-order'].onclick = change
  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyN' && !e.repeat && !g.choosing && !g.photo.active)
      change()
  })
  const messages = {
    paid: (e) =>
      (e.bonus
        ? tr('Perfect ×', 'مثالي ×') + run.perfect
        : e.full
          ? tr('Full cup', 'كوب كامل')
          : tr('Delivered', 'تم التوصيل')) +
      '  +' +
      e.cash +
      aed,
    empty: (e) =>
      causeName(e.reason) + ' · ' + tr('Collect fresh tea', 'خذ كوباً جديداً'),
    spill: (e) => causeName(e.reason) + '  −' + e.loss + '% · −' + e.cost + aed,
    pickup: () => tr('Fresh karak · Follow gold', 'كرك طازج · اتبع الذهبي'),
    jump: () =>
      tr('Soft landing · +30 on delivery', 'هبوط سلس · ٣٠ إضافية عند التوصيل'),
    tow: () => '',
    repaired: () =>
      tr('Repaired · Follow turquoise', 'تم الإصلاح · اتبع الفيروزي'),
    repair: () => tr('Car repaired · −4s', 'تم الإصلاح · −٤ ث'),
  }
  function paint() {
    mark(run)
    if (run.status === 'complete' || run.status === 'timeout') return
    // The marker still faces a moving camera while the driver waits.
    // After the suspension settles the dashboard stays put until launch.
    if (run.status === 'ready' && settle <= 0) return
    const p = run.target,
      t = g.vehicle.telemetry,
      wear = g.wear
    const button = ui['next-order']
    if (nav.hidden !== !!run.towing) nav.hidden = !!run.towing
    const hideNext = !!run.order || !!run.towing || !!run.fixed
    if (button.hidden !== hideNext) button.hidden = hideNext
    if (!run.towing) {
      const x = p.x - g.curPos.x,
        z = p.z - g.curPos.z,
        f = g.forward
      const turn = Math.atan2(f.x * z - f.z * x, x * f.x + z * f.z)
      arrow.style.transform =
        'rotate(' + Math.round((turn * 180) / Math.PI) + 'deg)'
      write(ui.metres, Math.round(Math.hypot(x, z)) + tr(' m', ' م'))
      write(label, p.cafe ? tr('Café', 'المقهى') : tr(p.en, p.ar))
      write(
        ui['stop-cut'],
        run.timePercent < 100
          ? tr('Time ', 'الوقت ') +
              '\u2066−' +
              (100 - run.timePercent) +
              '%\u2069'
          : '',
      )
      write(
        ui['stop-price'],
        run.order ? run.value + aed : tr('Refill', 'تعبئة'),
      )
    }
    const health = wear?.health ?? 100
    write(ui.fill, run.percent + '%')
    write(
      ui.tilt,
      run.risk > 0.65 ? tr('EASE OFF', 'خفّف') : tr('TEA', 'الكرك'),
    )
    write(ui.earnings, run.score + aed)
    write(
      ui.count,
      tr(
        run.delivered +
          (run.delivered === 1 ? ' drop' : ' drops') +
          ' · ×' +
          run.multiplier,
        'طلبات ' + run.delivered + ' · \u2066×' + run.multiplier + '\u2069',
      ),
    )
    write(ui.speed, Math.round(Math.abs(t.speedKph)) + tr(' km/h', ' كم/س'))
    const damage = 100 - health
    icon(damage)
    write(ui.health, damage + '%')
    const n = run.secondsLeft
    write(ui.time, Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0'))
    mast.classList.toggle('at-risk', run.risk > 0.65 || run.splash > 0.25)
    mast.classList.toggle('rush-end', n <= 10)
    mast.classList.toggle('returning', !!p?.cafe)
    mast.classList.toggle('damaged', damage >= 75)
    bar.style.transform = 'scaleX(' + run.progress.toFixed(3) + ')'
    warning.style.transform = 'scaleX(' + run.risk.toFixed(2) + ')'
    if (!hideNext) {
      const j = run.next
      write(
        button,
        '↻  ' +
          tr('Next', 'التالي') +
          ' · ' +
          tr(j.place.en, j.place.ar) +
          ' · ' +
          j.metres +
          tr(' m · ', ' م · ') +
          j.fee +
          aed,
      )
    }
    const event = run.event
    const ready = run.status === 'ready'
    if (!warned && run.risk >= 0.65) {
      warned = true
      signal(g, 'warn')
    }
    if (run.risk < 0.22) warned = false
    if (event !== prevEvent) {
      prevEvent = event
      if (
        (event.type === 'spill' || event.type === 'empty') &&
        g.settings.haptics &&
        g.input.activeId === 'touch'
      )
        navigator.vibrate?.(45)
      if (!ready)
        signal(
          g,
          event.type === 'paid'
            ? 'bank'
            : event.type === 'empty'
              ? 'spill'
              : event.type,
        )
    }
    const near =
      health <= 85 && run.cafes.some((c) => distance(c, g.curPos) < radius + 18)
    let note = ''
    if (run.towing) note = ''
    else if (ready)
      note = tr(
        'Accelerate to start · Follow gold',
        'اضغط الوقود للبدء · اتبع الذهبي',
      )
    else if (
      run.time - event.at < 2.15 &&
      !(event.type === 'pickup' && run.risk > 0.65)
    ) {
      note = messages[event.type](event)
      if (wear?.notice > 0 && event.type === 'spill')
        note += ' · ' + wear.title()
    } else if (near && run.left > 4 && !run.repaired)
      note = tr('Stop in café to repair · 4s', 'توقّف في المقهى للإصلاح · ٤ ث')
    else if (wear?.notice > 0 && damage < 75)
      note = wear.title() + tr(' hit', ' تضرّر')
    else if (run.risk > 0.65 && run.order)
      note = causeName(run.cause) + ' · ' + tr('Ease off', 'خفّف')
    else if (damage >= 75 && wear?.notice > 0)
      note = tr('100% damage · 5s tow', 'ضرر ١٠٠٪ · سحب لمدة ٥ ث')
    else if (!run.order && run.fixed)
      note = tr('Set route · Follow turquoise', 'مسار محدد · اتبع الفيروزي')
    else if (!run.order)
      note =
        g.input.activeId === 'gamepad'
          ? tr('D-pad → to change order', 'غيّر الطلب بزر الاتجاه الأيمن')
          : tr('Tap ↻ or N to change order', 'اضغط ↻ أو N لتغيير الطلب')
    else if (duel.target != null)
      note = tr('Target ', 'الهدف ') + duel.target + aed
    write(ui['shift-note'], note)
    if (
      run.time >= drawAt ||
      (!run.order && drawAt < Infinity) ||
      (run.order && drawAt === Infinity)
    ) {
      glass(cup, run, g.chase.reducedMotion)
      drawAt = run.order ? run.time + 1 / 32 : Infinity
    }
  }
  function fresh() {
    run = new DeliveryRun(dispatch, g.curPos)
    last = null
    settle = 1
    drawAt = elapsed = 0
    ended = false
    prevEvent = run.event
    card.clear()
    body.classList.remove('karak-finished')
    g.highlights?.reset()
    paint()
  }
  const restart = g.restartRun.bind(g)
  g.restartRun = () => {
    if (g.choosing || g.photo.active) return
    if (!dispatch.fixed) dispatch.deal()
    restart(true)
    fresh()
    g.audio.setMuted(g.settings.muted)
  }
  function finishShift() {
    ended = true
    g.wear.cancelTow()
    const record = run.score > best
    best = Math.max(best, run.score)
    saveShift(dispatch, best)
    body.classList.add('karak-finished')
    g.audio.setMuted(true)
    card.show(run, tr('Mleiha', 'مليحة'), best, record, region, duel, g)
    const { entry, text } = prize('karak', run.medal, tr)
    if (entry) finish.querySelector('.k-recap strong')?.append(' · ' + text)
  }
  fresh()
  return {
    get run() {
      return run
    },
    duel,
    region: 'fossilrock',
    scale: 1,
    readyHint() {},
    change,
    clock(now, paused) {
      blocked = paused
      elapsed = paused || last === null ? 0 : Math.max(0, (now - last) / 1000)
      last = paused ? null : now
    },
    drive(input) {
      if (blocked || ended) return false
      if (run.status === 'ready') {
        if (Math.abs(input.throttle) > 0.035 || input.brake > 0.035) {
          run.start()
          elapsed = 0
        } else {
          settle -= elapsed
          return settle > 0
        }
      }
      run.clock(elapsed)
      if (run.towing && !g.extreme.destroyed) run.resume(g.curPos)
      return run.status === 'running'
    },
    tow() {
      run.tow()
    },
    step(dt, wear) {
      run.step(dt, wear, g.curPos)
    },
    tick() {
      if (blocked || ended) return
      paint()
      if (run.status !== 'ready') g.highlights?.observe(elapsed)
      if (run.status === 'timeout' || run.status === 'complete') finishShift()
    },
  }
}
