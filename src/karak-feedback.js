import { tr } from './experience.js'
import { dangerLine } from './karak-run.js'

export const causeName = (key) => {
  const names = {
    bumps: ['Bumps', 'مطبات'],
    slope: ['Steep slope', 'منحدر'],
    turn: ['Hard turn', 'انعطاف حاد'],
    roll: ['Rollover', 'انقلاب'],
    slide: ['Drift', 'انزلاق'],
    speed: ['Speed', 'السرعة'],
    air: ['Big jump', 'قفزة'],
    landing: ['Landing', 'هبوط'],
    brake: ['Hard brake', 'فرملة قوية'],
    barrier: ['Barrier', 'حاجز'],
    edge: ['Off course', 'خارج المسار'],
  }
  return tr(...names[key])
}
export const suggestion = (key) => {
  const tips = {
    bumps: ['Ease off before the bumps.', 'خفف السرعة قبل المطبات.'],
    slope: ['Cross steep slopes more slowly.', 'تمهل على المنحدرات.'],
    turn: [
      'Slow before turning and steer gently.',
      'خفف قبل المنعطف ووجّه برفق.',
    ],
    roll: [
      'Approach steep dunes straight on.',
      'واجه الكثبان الشديدة بخط مستقيم.',
    ],
    slide: ['Straighten up before accelerating.', 'اعتدل قبل التسارع.'],
    speed: ['Try shorter bursts of speed.', 'جرّب تسارعاً أقصر.'],
    air: ['Lift before the crest.', 'خفف قبل القمة.'],
    landing: ['Ease off before a jump.', 'خفف قبل القفزة.'],
    brake: ['Lift earlier and brake gently.', 'خفف مبكراً وافرمل برفق.'],
    barrier: [
      'Line up with the gate before pushing.',
      'توسّط البوابة قبل التسارع.',
    ],
    edge: ['Use the tracks to stay on course.', 'اتبع آثار الإطارات.'],
  }
  return tr(...tips[key])
}
export const medalName = (i) =>
  tr(
    ['Rookie', 'Bronze', 'Silver', 'Gold'][i],
    ['مبتدئ', 'برونز', 'فضة', 'ذهب'][i],
  )

// Short, disposable glass and splash effects go through the game's effects bus.
export function signal(g, type) {
  const engine = g.audio.engine
  if (!engine?.running || g.settings.muted) return
  const ctx = engine.ctx
  const spill = type === 'spill'
  const src = spill ? engine.createNoiseSource() : ctx.createOscillator()
  const gain = ctx.createGain(),
    t = ctx.currentTime
  const len = spill ? 0.34 : type === 'bank' ? 0.25 : 0.115
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.Q.value = spill ? 1.7 : 0.6
  filter.frequency.setValueAtTime(spill ? 1750 : 1400, t)
  if (spill) filter.frequency.exponentialRampToValueAtTime(260, t + len)
  else {
    src.frequency.setValueAtTime(type === 'bank' ? 1190 : 640, t)
    src.frequency.exponentialRampToValueAtTime(
      type === 'bank' ? 1810 : 470,
      t + 0.075,
    )
  }
  gain.gain.setValueAtTime(0, t)
  gain.gain.linearRampToValueAtTime(spill ? 0.48 : 0.095, t + 0.008)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + len)
  src.connect(filter).connect(gain).connect(engine.world)
  src.onended = () => {
    src.disconnect()
    gain.disconnect()
    filter.disconnect()
  }
  src.start(t)
  src.stop(t + len + 0.01)
}
const set = (el, s) => {
  if (el.textContent !== s) el.textContent = s
}
export function rushDisplay(hud, g, ready, duel) {
  const strip = document.createElement('div')
  strip.className = 'k-rush'
  strip.innerHTML = `<div class="rush-feedback"><strong></strong><em dir="auto"></em></div><div class="rush-bottom"><small>${tr('Spill', 'انسكاب')}</small><div class="rush-track"><i></i></div><small class="rush-target"></small></div>`
  hud.append(strip)
  const badge = strip.querySelector('strong'),
    message = strip.querySelector('em'),
    fill = strip.querySelector('i'),
    target = strip.querySelector('.rush-target')
  let focused = false
  let prev = null,
    warned = false,
    tier = 0,
    awardUntil = 0
  function intro(run) {
    const id = g.karak?.device?.()
    const n = run.rules.rush
    const rival = duel.target
    const rivalGoal = rival != null
    const title =
      duel.turn === 2
        ? tr('P2 · Beat ' + rival, 'اللاعب ٢ · تجاوز ' + rival)
        : duel.turn === 1
          ? tr('Player 1 · 60s', 'اللاعب ١ · ٦٠ ث')
          : rivalGoal
            ? tr('Beat ' + rival + ' pts', 'تجاوز ' + rival + ' نقطة')
            : tr('Karak Rush  /  60s', 'سباق الكرك  /  ٦٠ ث')
    const label =
      run.day && !duel.turn && !rivalGoal
        ? tr('Daily cup ', 'كأس اليوم ') +
          run.day.slice(6) +
          '/' +
          run.day.slice(4, 6)
        : title
    const push =
      id === 'pad'
        ? tr('Fast', 'أسرع')
        : id === 'keyboard'
          ? 'W + Shift'
          : tr('Push', 'تسارع')
    const slow =
      id === 'pad'
        ? tr('Drive', 'انطلق')
        : id === 'keyboard'
          ? 'W'
          : tr('Ease off', 'خفف')
    ready.innerHTML = `<div class="rush-info"><header>${label}<small>${tr('1 pt / metre', 'نقطة لكل متر')}</small></header>
    <div><b>${push}</b>${tr(n + '+ km/h for 2× · 3× after ' + run.rules.triple + ' m', n + ' كم/س لضعفين · 3× بعد ' + run.rules.triple + ' م')}</div>
    <div><b>${slow}</b>${tr('Below ' + n + ' saves the bonus', 'تحت ' + n + ' لحفظ المكافأة')}</div>
    <div><b>${tr('Spill', 'انسكاب')}</b>${tr('A full bar costs tea + bonus', 'امتلاء الشريط يفقدك الكرك والمكافأة')}</div>
    <footer>${tr('Speed, turns and jumps raise risk. Reach 4× in red.', 'السرعة والانعطاف والقفز تزيد الخطر. ٤ أضعاف في الأحمر.')}</footer></div>`
  }
  function reset() {
    prev = null
    focused = false
    strip.classList.remove('k-focus')
    warned = false
    tier = awardUntil = 0
    hud.classList.add('k-idle')
    document.body.classList.remove('rush-cashable')
    strip.hidden = true
  }
  function show(run) {
    if (run.status === 'ready') return
    if (strip.hidden) {
      strip.hidden = false
      hud.classList.remove('k-idle')
    }
    const n = run.rules.rush,
      e = run.event
    const risk = run.risk
    const rush = run.multiplier > 1
    const critical = risk >= dangerLine
    if (focused !== run.focus > 0) {
      focused = run.focus > 0
      strip.classList.toggle('k-focus', focused)
      if (focused) signal(g, 'warn')
    }
    const level = run.medal
    const rival = duel.target
    const goal = rival ?? run.rules.medals[level]
    const readyToCash = run.pending > 0
    document.body.classList.toggle('rush-cashable', readyToCash)
    if (prev !== e) {
      prev = e
      signal(g, e.type)
      if (
        e.type === 'spill' &&
        g.settings.haptics &&
        g.input.activeId === 'touch'
      )
        navigator.vibrate?.(45)
    }
    if (!warned && risk >= 0.4 && run.rising) {
      warned = true
      signal(g, 'warn')
    }
    if (risk < 0.2) warned = false
    const newTier = level > tier
    if (newTier) {
      tier = level
      awardUntil = run.time + 1.6
      if (!rival && !critical) signal(g, 'bank')
    }
    const style = critical ? 'danger' : risk >= 0.34 ? 'warn' : 'safe'
    if (strip.dataset.level !== style) strip.dataset.level = style
    const width = risk.toFixed(2)
    if (fill.dataset.width !== width) {
      fill.dataset.width = width
      fill.style.transform = 'scaleX(' + width + ')'
    }
    set(
      target,
      rival != null
        ? run.score > rival
          ? tr('Beaten', 'تفوّقت')
          : tr('Beat ', 'تجاوز ') + goal
        : run.time < awardUntil
          ? medalName(level) + ' ✓'
          : goal
            ? medalName(level + 1) + ' ' + goal
            : medalName(3) + ' ✓',
    )
    let state = 'steady',
      left,
      right
    const device = g.karak?.device?.()
    const drive =
      device === 'pad'
        ? tr('Tap Drive', 'اضغط انطلق')
        : device === 'keyboard'
          ? tr('Lift Shift', 'اترك Shift')
          : tr('Ease off', 'خفف')
    const fast =
      device === 'pad'
        ? tr('Fast', 'أسرع')
        : device === 'keyboard'
          ? 'Shift'
          : tr('Push', 'تسارع')
    if (
      e &&
      run.time - e.at < (e.type === 'spill' ? 1.42 : 0.95) &&
      !(critical && rush)
    ) {
      state = e.type
      if (state === 'spill') {
        left = '−' + e.loss + '% ' + tr('tea', 'كرك')
        right =
          causeName(e.reason) +
          (e.amount
            ? tr(' · lost ', ' · خسرت ') + e.amount
            : tr(' · slow down', ' · خفف'))
      } else {
        left = '+' + e.amount
        right = e.saved
          ? tr('4× saved!', 'حُفظت مكافأة ٤×!')
          : tr('Bonus saved!', 'حُفظت المكافأة!')
      }
    } else if (run.locked) {
      state = 'warn'
      left = tr('Cool off', 'تمهل')
      right = tr(
        'Below ' + n + ' to earn again',
        'خفف تحت ' + n + ' لتكسب مجدداً',
      )
    } else if (rush) {
      state = risk >= 0.34 ? 'warn' : 'rush'
      left = run.multiplier + '×  +' + run.pending
      if (focused) right = tr('Slow motion · ', 'تباطؤ · ') + drive
      else if (run.multiplier === 4) right = drive + tr(' to save', ' للحفظ')
      else if (run.time > 56 && !critical)
        right = tr('Auto-save at 0s', 'حفظ عند الصفر')
      else if (risk >= 0.34) {
        if (run.cause === 'speed')
          right =
            device === 'pad'
              ? tr('Speed · slide to Drive', 'سرعة · اضغط انطلق')
              : tr('Speed · ease off', 'سرعة · خفف')
        else if (run.cause === 'turn' || run.cause === 'slide')
          right = causeName(run.cause) + tr(' · straighten', ' · اعتدل')
        else right = causeName(run.cause) + tr(' · ease off', ' · خفف')
      } else if (run.multiplier === 3) right = drive + tr(' to save', ' للحفظ')
      else right = tr('Below ' + n + ' to save', 'خفف تحت ' + n + ' للحفظ')
    } else if (risk > 0.21 && run.rising) {
      state = 'warn'
      left = causeName(run.cause)
      right =
        run.cause === 'turn' || run.cause === 'slide'
          ? tr('Straighten up', 'اعتدل')
          : tr('Ease off', 'خفف السرعة')
    } else {
      left = run.metres + tr(' m', ' م')
      right =
        run.risk > 0.09
          ? tr('Steady · cooling', 'ثبات · يهدأ')
          : fast + '  ' + n + tr('+ km/h for 2×', '+ كم/س لضعفين')
    }
    if (state !== strip.dataset.state) strip.dataset.state = state
    set(badge, left)
    set(message, right)
  }
  return { reset, show, intro }
}
