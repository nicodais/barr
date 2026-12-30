import { prize } from './series.js'
import { rushDisplay } from './karak-feedback.js'
import { highScore, scoreKey, KarakDuel } from './karak-challenge.js'
import { wadiBed } from './wadi-bed.js'
import { wadiScene } from './wadi-scene.js'
import { WadiProgress } from './wadi.js'
import { KarakRun, duration } from './karak-run.js'
import { glass } from './karak-glass.js'
import { deliveryMode } from './delivery-mode.js'
import { results } from './karak-card.js'
import { places, tr } from './experience.js'

export function karakMode(g) {
  if (window.Desert.delivery) return deliveryMode(g, window.Desert.delivery)
  const body = document.body
  body.classList.add('karak-mode')
  const course = window.Desert.wadi
  const launchS = 0
  const launchDistance = course ? course.distance(launchS) : 0
  const region = course ? 'wadi' : g.settings.region
  const key = 'shamal.karak.best.' + region
  const name = course ? tr('Wadi Sabr', 'وادي الصبر') : tr(...places[region])
  const duel = new KarakDuel(window.Desert.rival ?? null)
  let best = highScore(region),
    furthest = 0
  try {
    const v = Number(localStorage.getItem(key))
    if (Number.isSafeInteger(v) && v > 0) furthest = v
  } catch {}
  const hud = document.createElement('div')
  hud.className = 'karak-hud'
  hud.dir = 'ltr'
  hud.innerHTML = `<canvas width="192" height="208" aria-hidden="true"></canvas>
 <div class="k-tea"><span>${tr('Karak', 'كرك')}</span><b></b></div>
 <div class="k-road"><b></b><span></span><i></i></div>
 <div class="k-clock"><span>${tr('Time', 'الوقت')}</span><b></b></div>
 <div class="k-line"></div><div class="k-ready" dir="auto"></div>`
  document.getElementById('ui').append(hud)
  const part = (selector) => hud.querySelector(selector)
  const cup = part('canvas').getContext('2d')
  const tea = part('.k-tea b'),
    road = part('.k-road b'),
    speed = part('.k-road span'),
    damageBar = part('.k-road i'),
    timer = part('.k-clock b'),
    bar = part('.k-line'),
    ready = part('.k-ready')
  const display = rushDisplay(hud, g, ready, duel)
  const finish = g.finish.element
  const card = results(finish, (pass = false) => {
    if (finish.hidden) return
    if (pass === true) duel.handOver(run.score)
    else duel.solo()
    g.input.touch.resetState?.()
    g.restartRun(true)
  })
  let route,
    turn = 0,
    warning = 0
  const sample = {}
  const zones = [
    tr('Washboards', 'مطبات'),
    tr('Side slope', 'ميل جانبي'),
    tr('Rock steps', 'درجات صخرية'),
    tr('Narrow ridge', 'حافة ضيقة'),
    tr('Cross ruts', 'أخاديد'),
    tr('Chicane', 'تعرجات'),
  ]
  function recoverCourse() {
    let { x, z, yaw } = route.recovery()
    if (route.s < launchS) {
      route.s = launchS
      ;({ x, z, yaw } = course.start)
    }
    run.relocate()
    g.placeOnCourse(x, z, yaw, 0)
    settling = 1.2
  }
  if (course) {
    wadiBed(g)
    wadiScene(g)
    g.recoverVehicle = recoverCourse
    hud.classList.add('wadi-hud')
  }
  let settling = 0,
    run,
    last = null,
    elapsed = 0,
    carry = 0,
    flipped = false,
    blocked = true,
    painting = -1
  function fresh() {
    g.highlights?.reset()
    run = new KarakRun(!!course)
    if (course) {
      route = new WadiProgress()
      route.s = launchS
      route.next = 0
      route.high = launchDistance
    }
    turn = 0
    delete ready.dataset.turn
    ready.classList.remove('wadi-hit')
    warning = 0
    last = null
    elapsed = carry = 0
    flipped = false
    settling = 1.2
    painting = -1
    card.clear()
    ready.hidden = false
    body.classList.remove('karak-finished')
    hud.classList.remove('spilling', 'urgent')
    display.reset()
    readyHint()
    update(0)
  }
  function readyHint() {
    if (run.status !== 'ready') return
    display.intro(run)
  }
  const set = (el, msg) => {
    if (el.textContent !== msg) el.textContent = msg
  }
  function update(kph) {
    const left = duration - run.time
    const remaining = Math.ceil(left)
    set(tea, run.percent + '%')
    set(road, run.score + tr(' pts', ' ن'))
    display.show(run)
    const damage = 100 - (g.wear?.health ?? 100)
    if (damageBar.dataset.damage !== String(damage)) {
      damageBar.dataset.damage = damage
      damageBar.style.transform = 'scaleX(' + damage / 100 + ')'
      hud.classList.toggle('damaged', damage >= 75)
    }
    set(
      speed,
      damage
        ? tr('DMG ', 'الضرر ') + damage + '%'
        : Math.round(Math.abs(kph)) + tr(' km/h', ' كم/س'),
    )
    set(
      timer,
      remaining === 60 ? '1:00' : '0:' + String(remaining).padStart(2, '0'),
    )
    hud.classList.toggle('urgent', left <= 10)
    hud.classList.toggle('spilling', run.splash > 0.2 || run.tea < 0.2)
    bar.style.transform = 'scaleX(' + run.tea.toFixed(3) + ')'
    const frame = g.chase.reducedMotion ? 100 + run.tea : run.time
    if (painting !== frame) {
      glass(cup, run, g.chase.reducedMotion)
      painting = frame
    }
  }
  function end() {
    g.wear.cancelTow()
    // Player two is a guest. Keep the owner's distance and score intact.
    const guest = duel.turn === 2
    const record = !guest && run.score > best
    if (!guest) {
      best = Math.max(best, run.score)
      furthest = Math.max(furthest, run.metres)
      try {
        localStorage.setItem(key, String(furthest))
        localStorage.setItem(scoreKey(region), String(best))
      } catch {}
    }
    body.classList.add('karak-finished')
    g.audio.setMuted(true)
    card.show(run, name, best, record, region, duel, g)
    if (!guest) {
      const { entry, text } = prize('karak', run.medal, tr)
      if (entry) {
        const note = g.finish.element.querySelector('.k-recap > :first-child')
        if (note) note.append('   ·   ' + text)
      }
    }
  }
  // Preserve the pause, keyboard and gamepad machinery of the existing event
  // results panel, but keep this attempt tied to one desert.
  const menu = g.menu,
    sync = menu.sync.bind(menu)
  menu.regionRow.parentElement.hidden = true
  menu.extremeButton.closest('.extreme-option').hidden = true
  menu.sync = () => {
    sync()
    menu.driveRow.children[0].textContent = tr(
      'Restart Karak',
      'إعادة تحدي الكرك',
    )
    menu.driveRow.children[1].hidden = true
  }
  const restart = g.restartRun.bind(g)
  g.restartRun = () => {
    if (g.choosing || g.photo.active) return
    restart(true)
    fresh()
    g.audio.setMuted(g.settings.muted)
  }
  const recover = g.vehicle.onRecover
  g.vehicle.onRecover = (reason) => {
    run.relocate()
    settling = 1.2
    if (reason === 'rollover') flipped = true
    recover(reason)
  }
  const boundary = g.respawnTowardCentre.bind(g)
  g.respawnTowardCentre = () => {
    run.relocate()
    boundary()
  }
  fresh()
  return {
    region,
    duel,
    readyHint,
    get scale() {
      return run.scale
    },
    get route() {
      return route
    },
    get run() {
      return run
    },
    clock(now, paused) {
      blocked = paused
      elapsed = paused || last === null ? 0 : Math.max(0, (now - last) / 1000)
      last = paused ? null : now
    },
    drive(input) {
      if (blocked) return false
      if (
        run.status === 'ready' &&
        (Math.abs(input.throttle) > 0.035 || input.brake > 0.035)
      ) {
        ready.replaceChildren()
        ready.hidden = !course
        run.start()
        elapsed = 0
        run.x = g.curPos.x
        run.z = g.curPos.z
      }
      // Let the suspension rest on the dune before the first input without
      // counting the initial drop or letting an idle car slide down a slope.
      if (run.status === 'ready' && settling > 0) {
        settling -= Math.min(0.25, elapsed)
        return true
      }
      return run.status === 'running'
    },
    tow() {
      run.relocate()
      flipped = false
    },
    tick(impact, physicsSeconds) {
      if (blocked || run.status !== 'running') return
      if (g.extreme.destroyed) {
        run.time = Math.min(duration, run.time + carry + elapsed)
        carry = 0
        update(0)
        if (run.time >= duration) {
          run.status = 'timeout'
          end()
        }
        return
      }
      // A 120 Hz screen can present two frames for one 60 Hz physics
      // sample. Keep the clock on wall time but measure each change once.
      if (!physicsSeconds) {
        carry += elapsed
        return
      }
      elapsed += carry
      carry = 0
      sample.physicsSeconds = physicsSeconds
      const q = g.curQuat,
        t = g.vehicle.telemetry
      sample.x = g.curPos.x
      sample.z = g.curPos.z
      sample.speed = Math.abs(t.speedKph) / 3.6
      sample.lift = g.input.vehicle.throttle < 0.1
      sample.heading = Math.atan2(
        2 * (q.w * q.y + q.x * q.z),
        1 - 2 * (q.x * q.x + q.y * q.y),
      )
      sample.roll = t.rollAngle
      sample.pitch = t.pitchAngle
      sample.slip = t.slipAngle
      sample.impact = impact
      sample.airborne = t.airborne
      sample.flipped = flipped
      if (course) {
        const error =
          elapsed > 0 &&
          route.update(
            sample.x,
            sample.z,
            sample.speed,
            Math.min(elapsed, 0.25),
          )
        sample.progress = route.high - launchDistance
        sample.penalty = error?.loss || 0
        sample.reason = error?.reason
        warning = Math.max(0, warning - elapsed)
        if (error) {
          warning = 1.25
          const penalty = tr('  ·  Rejoining', '  ·  عودة للمسار')
          set(
            ready,
            (error.reason === 'barrier'
              ? tr('Barrier hit', 'اصطدام بالحاجز')
              : tr('Off course', 'خارج المسار')) + penalty,
          )
        }
        ready.classList.toggle('wadi-hit', warning > 0)
        // Indicate the line ahead, not just the side of the lane the car
        // occupies. Hysteresis prevents the cue flickering during corrections.
        const line = course.point(route.s + 13)
        const angle =
          Math.atan2(line.x - sample.x, line.z - sample.z) - sample.heading
        const offset = Math.sin(angle)
        const cue =
          warning || Math.abs(offset) < (turn ? 0.13 : 0.24)
            ? 0
            : Math.sign(offset)
        if (turn !== cue) {
          turn = cue
          if (turn) ready.dataset.turn = turn > 0 ? 'left' : 'right'
          else delete ready.dataset.turn
        }
        if (!warning) {
          const id = String((route.next % 24) + 1).padStart(2, '0')

          set(
            ready,
            tr('Gate ', 'بوابة ') +
              id +
              '   /   ' +
              route.remaining +
              tr(' m', ' م') +
              '   ·   ' +
              zones[route.hazard],
          )
        }
      }
      run.advance(elapsed, sample)
      if (sample.penalty && run.status === 'running') recoverCourse()
      update(t.speedKph)
      g.highlights?.observe(elapsed)
      if (run.status !== 'running') end()
    },
  }
}
