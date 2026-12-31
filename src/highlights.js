import { storyCut } from './story.js'
import { glass } from './karak-glass.js'
import { challengeCode } from './karak-challenge.js'
import { timeText } from './sprint.js'
import { History, pose, deliveryStory } from './recorder.js'
import { replayStage } from './replay-stage.js'
import { clipWindow } from './clip-window.js'
import { snapshot, captureMovie, recorderType } from './replay-capture.js'
const glyph = (path) =>
  '<svg width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true"><path d="' +
  path +
  '"/></svg>'
const pauseIcon = glyph('M8 5v14M16 5v14')
const playIcon = glyph('M6 4l13 8-13 8z')
const photoIcon = glyph(
  'M3 7h4l2-3h6l2 3h4v13H3z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
)
const movieIcon = glyph('M3 5h12v14H3z M15 10l6-3v10l-6-3')
const replayIcon = glyph('M3 11a9 9 0 1 1 2 7 M3 4v7h7')
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x))

export function highlights(g, places, tr) {
  // The camera belongs to the drive, independent of the stunt scorer.
  const canRecord = () => !!(g.karak?.region || g.settings.region)
  const history = new History(),
    frame = pose()
  let scene,
    running = false,
    requested = false,
    active = false,
    returnToDrive = false
  let playhead = 0,
    angle = 0,
    pace = 1,
    encoder = null,
    recordStart = 0,
    selection = null,
    busy = false,
    dirty = false
  let takeStill = false,
    takeClip = false,
    generation = 0,
    lastAspect = 0,
    recent = null,
    savedUrl = null,
    savedFile = null
  let idle = 0,
    lastTime = 0
  const type = recorderType()
  const keepsake =
    type && g.karak?.run?.delivery ? deliveryStory(history) : null
  const body = document.body
  const trigger = document.createElement('button')
  trigger.type = 'button'
  trigger.className = 'run-replay'
  trigger.innerHTML =
    replayIcon +
    '<span>' +
    tr('Instant replay', 'إعادة فورية') +
    '</span><b dir="ltr"></b>'
  trigger.hidden = true
  g.menu.element.querySelector('.pause-primary').parentElement.after(trigger)
  const area = () => g.karak?.region || history.region
  const place = () =>
    g.circuits?.title() ||
    g.challenge?.title ||
    g.expedition?.title ||
    (area() === 'wadi'
      ? tr('Wadi Sabr', 'وادي الصبر')
      : places[area()]?.[document.documentElement.lang === 'ar' ? 1 : 0] ||
        area())
  let finishButton, glassCtx, points, level
  if (g.karak) {
    finishButton = document.createElement('button')
    finishButton.type = 'button'
    finishButton.hidden = true
    finishButton.className = 'k-watch'
    finishButton.innerHTML = replayIcon + tr('Replay', 'إعادة')
    finishButton.onclick = () => request(true)
    g.finish.element.querySelector('.k-retry').after(finishButton)
  }
  const overlay = document.createElement('section')
  overlay.className = 'review'
  overlay.hidden = true
  overlay.setAttribute('role', 'dialog')
  overlay.setAttribute('aria-modal', 'true')
  overlay.setAttribute('aria-label', tr('Instant replay', 'إعادة فورية'))
  const views = [
    tr('Chase', 'مطاردة'),
    tr('Side', 'جانبية'),
    tr('Aerial', 'جوّية'),
    tr('Onboard', 'على المركبة'),
    tr('Film', 'سينما'),
    tr('Wheel', 'عجلة'),
  ]
  overlay.innerHTML = `
 <div class="review-head">
   <div><strong>${tr('REPLAY', 'إعادة')}</strong><span dir="ltr"></span></div>
   <button class="review-exit" aria-label="${tr('Close replay', 'أغلق الإعادة')}">${glyph('M5 5l14 14M19 5L5 19')}</button>
 </div>
 <div class="review-tools">
  <div class="review-info">
    <span class="review-clock" dir="ltr"></span>
    <span class="review-status" aria-live="polite"></span>
    <span class="review-speed" dir="ltr"></span>
  </div>
  <input aria-label="${tr('Replay position', 'موضع الإعادة')}" type="range" min="0" max="1000" value="0" step="1" dir="ltr">
  <div class="review-deck">
   <button class="review-play"></button>
   <button class="review-camera"></button>
   <button class="review-pace" dir="ltr" aria-label="${tr('Playback speed', 'سرعة التشغيل')}">1×</button>
   <button class="review-snap" aria-label="${tr('Save a photo', 'حفظ صورة')}">${photoIcon}</button>
   <button class="review-film">${movieIcon}<span>${tr('Clip', 'مقطع')}</span></button>
  </div>
  <div class="review-save" hidden>
    <a download>${tr('Download', 'تنزيل')}</a>
    <button class="review-share">${tr('Share', 'مشاركة')}</button>
    <button class="review-back">${tr('Done', 'تم')}</button>
  </div>
 </div>`
  if (g.karak) {
    const live = document.createElement('div')
    live.className = 'review-tea'
    live.innerHTML =
      '<canvas width="192" height="208"></canvas><div><strong dir="ltr"></strong><span dir="ltr"></span></div>'
    overlay.append(live)
    glassCtx = live.querySelector('canvas').getContext('2d')
    points = live.querySelector('strong')
    level = live.querySelector('span')
  }
  body.append(overlay)
  const find = (s) => overlay.querySelector(s)
  const exit = find('.review-exit'),
    play = find('.review-play'),
    view = find('.review-camera'),
    speed = find('.review-pace')
  const snap = find('.review-snap'),
    film = find('.review-film'),
    slider = find('input'),
    status = find('.review-status')
  const clock = find('.review-clock'),
    kph = find('.review-speed'),
    region = find('.review-head span')
  const deck = find('.review-deck'),
    save = find('.review-save'),
    saveAs = find('a'),
    share = find('.review-share'),
    back = find('.review-back')
  film.hidden = !type
  const aria = (node, label) => {
    node.title = label
    node.setAttribute('aria-label', label)
  }
  aria(film, tr('Save a video of this run', 'احفظ مقطعاً من هذه الجولة'))
  function refresh() {
    play.innerHTML = running
      ? pauseIcon
      : playhead >= history.to
        ? replayIcon
        : playIcon
    aria(play, running ? tr('Pause', 'توقّف مؤقت') : tr('Play', 'تشغيل'))
    overlay.classList.toggle('watch-tyre', angle === 5)
    if (angle !== 5) region.textContent = place()
    view.textContent = views[angle]
    aria(view, tr('Change camera', 'تغيير الكاميرا') + ' · ' + views[angle])
    speed.textContent = pace + '×'
    status.textContent = ''
    dirty = true
  }
  function progress() {
    if (angle === 5) {
      const d = frame.wheelDepth
      const label =
        d == null
          ? tr('In air', 'في الهواء')
          : tr('Sink ' + d + ' mm', 'غوص ' + d + ' مم')
      if (region.textContent !== label) region.textContent = label
    }
    const t = playhead - history.from
    clock.textContent =
      t.toFixed(1) + ' / ' + history.duration.toFixed(1) + ' s'
    kph.textContent = Math.round(frame.telemetry.speedKph) + ' km/h'
    if (frame.cup) {
      const r = frame.cup
      if (glassCtx) glass(glassCtx, r, r.reduced)
      points.textContent =
        r.score +
        ' ' +
        (g.karak.run.delivery ? tr('AED', 'د.إ') : tr('pts', 'نقطة'))
      level.textContent =
        r.percent + '%  ·  ' + Math.max(0, 60 - r.time).toFixed(1) + ' s'
    }
    if (frame.sprint)
      kph.textContent =
        (frame.sprint.points != null
          ? frame.sprint.points + ' ' + tr('pts', 'نقطة')
          : timeText(frame.sprint.time)) +
        '   /   ' +
        kph.textContent
    slider.value = String(Math.round((t * 1000) / history.duration))
    slider.style.setProperty('--pc', slider.value / 10 + '%')
    const zoom = !!type && pace < 1
    slider.classList.toggle('review-cut', zoom)
    if (zoom) {
      const { from, to } = selection || clipWindow(history, playhead, pace)
      const a = from - history.from,
        b = to - history.from
      slider.style.setProperty('--cut-left', (a * 100) / history.duration + '%')
      slider.style.setProperty(
        '--cut-right',
        (b * 100) / history.duration + '%',
      )
      slider.setAttribute(
        'aria-valuetext',
        t.toFixed(1) +
          ' s · ' +
          tr('Clip', 'مقطع') +
          ' ' +
          a.toFixed(1) +
          ' – ' +
          b.toFixed(1) +
          ' s',
      )
    } else slider.removeAttribute('aria-valuetext')
  }
  function pending(state) {
    busy = state
    slider.disabled = state
    for (const control of deck.children) control.disabled = state
  }
  function dismiss() {
    selection = null
    if (savedUrl) URL.revokeObjectURL(savedUrl)
    savedUrl = null
    savedFile = null
    saveAs.removeAttribute('href')
    save.hidden = true
    deck.hidden = false
    pending(false)
    refresh()
  }
  function cancel() {
    ++generation
    encoder?.stop(true)
    encoder = null
    takeStill = takeClip = false
    dismiss()
  }
  function offer(blob) {
    if (!active) return
    encoder = null
    running = false
    pending(false)
    dismiss()
    const name =
      'Shamal-' +
      area() +
      '-' +
      Date.now() +
      '.' +
      (blob.type === 'image/jpeg'
        ? 'jpg'
        : blob.type === 'video/mp4'
          ? 'mp4'
          : 'webm')
    savedUrl = URL.createObjectURL(blob)
    saveAs.download = name
    saveAs.href = savedUrl
    deck.hidden = true
    save.hidden = false
    slider.disabled = true
    share.hidden = true
    try {
      savedFile = new File([blob], name, { type: blob.type })
      share.hidden = !(
        navigator.share && navigator.canShare?.({ files: [savedFile] })
      )
    } catch {}
    status.textContent = blob.type.startsWith('video')
      ? tr('Clip ready', 'المقطع جاهز')
      : tr('Photo ready', 'الصورة جاهزة')
    saveAs.focus({ preventScroll: true })
  }
  share.onclick = async () => {
    if (!savedFile) return
    try {
      await navigator.share({ title: 'Shamal', files: [savedFile] })
    } catch (e) {
      if (e.name !== 'AbortError')
        status.textContent = tr('Use Download', 'استخدم التنزيل')
    }
  }
  back.onclick = () => {
    dismiss()
    play.focus({ preventScroll: true })
  }
  function failed() {
    cancel()
    running = false
    refresh()
    status.textContent = tr('Capture unavailable', 'التصوير غير متاح')
  }
  let story = false
  if (g.karak && type)
    g.postcard = () => {
      request(true)
      story = requested
    }
  function request(resume) {
    if (
      !canRecord() ||
      g.choosing ||
      g.garage.visible ||
      g.photo.active ||
      g.extreme.destroyed ||
      history.duration < 0.66 ||
      active ||
      requested
    )
      return
    returnToDrive = resume
    if (!g.menu.isOpen) g.menu.toggle()
    requested = true
  }
  trigger.onclick = () => request(false)
  function start() {
    requested = false
    if (history.duration < 0.66 || !canRecord() || !g.menu.isOpen) return
    if (story) keepsake?.select()
    scene ??= replayStage(g, history, frame)
    active = true
    scene.start()
    playhead = history.from
    pace = 1
    angle = history.duration >= 5.25 && !g.chase.reducedMotion ? 4 : 0
    running = true
    body.classList.add('watching')
    overlay.hidden = false
    region.textContent = place()
    frame.code =
      g.karak && !g.finish.element.hidden
        ? g.karak.run.code || challengeCode(area(), g.karak.run.score)
        : ''
    g.input.touch.resetState?.()
    refresh()
    if (story) {
      story = false
      angle = 0
      selection = storyCut(history, g.karak.run)
      playhead = selection.from
      takeClip = true
      refresh()
      pending(true)
      status.textContent = tr('Saving story…', 'جارٍ الحفظ…')
      exit.focus({ preventScroll: true })
    } else play.focus({ preventScroll: true })
  }
  function close() {
    requested = false
    if (!active) return
    cancel()
    active = running = false
    overlay.hidden = true
    body.classList.remove('watching')
    scene.restore()
    keepsake?.restore()
    g.input.touch.resetState?.()
    if (returnToDrive && g.menu.isOpen) {
      g.menu.toggle()
      if (!g.finish.element.hidden)
        (finishButton || g.finish.element.querySelector('button'))?.focus({
          preventScroll: true,
        })
    } else if (g.menu.isOpen) trigger.focus({ preventScroll: true })
  }
  exit.onclick = close
  play.onclick = () => {
    if (playhead >= history.to) playhead = history.from
    running = !running
    refresh()
  }
  slider.oninput = () => {
    running = false
    playhead = history.from + (history.duration * Number(slider.value)) / 1000
    refresh()
  }
  speed.onclick = () => {
    pace = pace === 1 ? 0.5 : pace === 0.5 ? 0.25 : 1
    refresh()
  }
  view.onclick = () => {
    angle = (angle + 1) % views.length
    refresh()
  }
  snap.onclick = () => {
    running = false
    takeStill = true
    refresh()
    pending(true)
  }
  film.onclick = () => {
    if (!type) return
    takeClip = true
    selection = clipWindow(history, playhead, pace)
    playhead = selection.from
    running = true
    refresh()
    pending(true)
    status.textContent = tr('Saving clip…', 'جارٍ الحفظ…')
  }
  const keys = (e) => {
    if (!active) {
      if (
        e.code === 'KeyH' &&
        !e.repeat &&
        !e.ctrlKey &&
        !e.altKey &&
        !e.metaKey &&
        !g.menu.isOpen
      )
        request(true)
      return
    }
    if (e.code === 'Tab') {
      const order = [...overlay.querySelectorAll('button,input,a')].filter(
        (b) => !b.disabled && b.getClientRects().length,
      )
      const i = order.indexOf(document.activeElement)
      if (i < 0 || (e.shiftKey ? i === 0 : i === order.length - 1)) {
        e.preventDefault()
        order[e.shiftKey ? order.length - 1 : 0]?.focus()
      }
      return
    }
    if (
      ![
        'Space',
        'Escape',
        'KeyH',
        'KeyV',
        'ArrowLeft',
        'ArrowRight',
        'KeyP',
        'KeyC',
      ].includes(e.code)
    )
      return
    e.preventDefault()
    e.stopImmediatePropagation()
    if (e.code === 'Escape' || e.code === 'KeyH') {
      if (!e.repeat) close()
      return
    }
    if (busy || !save.hidden) return
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      playhead = clamp(
        playhead + (e.code === 'ArrowLeft' ? -0.14 : 0.14),
        history.from,
        history.to,
      )
      running = false
      refresh()
    } else if (!e.repeat) {
      if (e.code === 'KeyV') view.click()
      if (e.code === 'KeyP') snap.click()
      if (e.code === 'KeyC') film.click()
      if (e.code === 'Space') play.click()
    }
  }
  window.addEventListener('keydown', keys, true)
  window.addEventListener('resize', () => {
    dirty = true
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && active) {
      cancel()
      running = false
      refresh()
    }
  })
  function pad() {
    const pad = g.input.gamepad
    if (pad.consumePress('b') || pad.consumePress('menu')) close()
    else if (!busy) {
      const direction =
        pad.consumePress('left') || pad.consumePress('up')
          ? -1
          : pad.consumePress('right') || pad.consumePress('down')
            ? 1
            : 0
      const choose = pad.consumePress('a')
      if (!direction && !choose) return
      const items = [...overlay.querySelectorAll('button,a')].filter(
        (b) => !b.disabled && !!b.getClientRects().length,
      )
      const at = items.indexOf(document.activeElement)
      if (direction)
        items[(at + direction + items.length) % items.length]?.focus()
      if (choose) (items[at] || play).click()
    }
  }
  function watch(now, dt) {
    if (!active && !requested) return false
    if (!active && !g.paused) {
      if (!g.menu.isOpen) requested = false
      return false
    }
    try {
      if (requested) start()
      if (!active) return false
      if (!g.menu.isOpen) {
        close()
        return false
      }
      if (g.input.activeId === 'gamepad') pad()
      g.input.keyboard.endFrame()
      g.input.gamepad.endFrame()
      if (!active) return true
      const source = g.rig.renderer.domElement
      if (source.width / source.height !== lastAspect) {
        lastAspect = source.width / source.height
        dirty = true
      }
      if (!running && !dirty) return true
      if (encoder)
        playhead =
          selection.from +
          ((performance.now() - recordStart) * selection.pace) / 1000
      else if (running && !dirty) playhead += Math.min(dt, 0.1) * pace
      const end = selection?.to ?? history.to
      if (playhead >= end) {
        playhead = end
        running = false
        refresh()
      }
      scene.draw(playhead, angle)
      dirty = false
      progress()
      const place =
        area() === 'wadi' ? 'Wadi Sabr' : places[area()]?.[0] || area()
      const showScore =
        recent && Math.abs(recent.time - playhead) < 2.4 ? recent.points : 0
      const id = generation
      if (takeStill) {
        takeStill = false
        snapshot(source, frame, place, showScore, g.rig.renderer)
          .then((v) => {
            if (id === generation) offer(v)
          })
          .catch(() => {
            if (id === generation) failed()
          })
      }
      if (takeClip) {
        takeClip = false
        recordStart = performance.now()
        encoder = captureMovie(
          source,
          type,
          (blob) => {
            if (id === generation) offer(blob)
          },
          () => {
            if (id === generation) failed()
          },
          g.rig.renderer,
          selection?.story,
        )
      }
      if (encoder) {
        encoder.push(frame, place, showScore, !running)
        if (!running) {
          encoder.stop()
          encoder = null
        }
      }
      return true
    } catch (error) {
      console.error('Replay stopped', error)
      close()
      return true
    }
  }
  return {
    get active() {
      return active
    },
    get state() {
      return active ? frame : null
    },
    get duration() {
      return history.duration
    },
    watch,
    close,
    request,
    bank(e) {
      recent = { points: e.points, time: history.clock }
    },
    reset() {
      keepsake?.restore()
      keepsake?.reset()
      history.clear()
      recent = null
      trigger.hidden = true
      if (finishButton) finishButton.hidden = true
      idle = lastTime = 0
    },
    observe(dt) {
      if (
        !canRecord() ||
        g.extreme.destroyed ||
        g.choosing ||
        g.photo.active ||
        g.paused ||
        active
      )
        return
      // Leave the last manoeuvre available to someone parked up at the
      // bottom of a dune. A garage change or reset starts a new take.
      if (history.view !== g.view || history.region !== g.settings.region) {
        this.reset()
        history.view = g.view
        history.region = g.settings.region
      }
      // Record the final drive sample before pausing. Even if the lap
      // clock rolled over, the capture still belongs to the previous lap.
      const finish = g.finish?.element?.hidden === false
      if (
        !g.karak &&
        !finish &&
        g.vehicle.telemetry.speedKph < 2 &&
        !g.vehicle.telemetry.airborne
      ) {
        idle += dt
        if (!history.count || idle > 0.82) return
      } else idle = 0
      history.add(g, dt)
      keepsake?.observe()
      if (history.clock < lastTime) {
        lastTime = 0
        recent = null
      }
      const ready = history.duration >= 0.66

      if (trigger.hidden === ready) trigger.hidden = !ready
      if (finishButton && finishButton.hidden === ready)
        finishButton.hidden = !ready
      if (ready && history.clock - lastTime > 0.25) {
        lastTime = history.clock
        trigger.lastChild.textContent = history.duration.toFixed(1) + ' s'
      }
    },
  }
}
