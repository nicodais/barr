import { challengeCode } from './karak-challenge.js'
import { medalName, causeName, suggestion } from './karak-feedback.js'
import { tr } from './experience.js'
import { glass } from './karak-glass.js'

// The finish sampled the frame just submitted by Three. Test a tiny
// thumbnail before using it. Some phone WebGPU bridges yield black for
// drawImage. In that case use the supplied desert art, never a black card.
function finishImage(game, fallback) {
  const source = game?.rig?.renderer?.domElement
  if (!source?.width || !source.height) return fallback
  try {
    const probe = document.createElement('canvas')
    probe.width = probe.height = 8
    const ctx = probe.getContext('2d', { willReadFrequently: true })
    ctx.drawImage(source, 0, 0, 8, 8)
    const pixels = ctx.getImageData(0, 0, 8, 8).data
    let lo = 765,
      hi = 0
    for (let i = 0; i < pixels.length; i += 4) {
      const v = pixels[i] + pixels[i + 1] + pixels[i + 2]
      hi = Math.max(hi, v)
      lo = Math.min(lo, v)
    }
    return hi - lo > 28 ? source : fallback
  } catch {
    return fallback
  }
}

function quip(r) {
  if (r.delivery)
    return r.status === 'complete'
      ? tr('All 10 delivered!', 'تم توصيل الطلبات العشرة!')
      : tr('Time’s up!', 'انتهى الوقت!')
  if (r.status === 'empty') {
    if (r.topCause === 'roll')
      return tr('One very well shaken Karak.', 'كرك مخضوض على الآخر.')
    if (r.topCause === 'landing')
      return tr(
        'The car landed. The tea kept flying.',
        'السيارة هبطت والكرك ما زال يطير.',
      )
    return tr('I watered the desert.', 'سقيت الصحراء بالكرك.')
  }
  if (!r.spills) return tr('Full glass. Steady hands.', 'كوب كامل ويد ثابتة.')
  if (r.percent <= 10)
    return tr('One last sip. Make it count.', 'آخر رشفة. بالعافية!')
  if (r.saves > 0)
    return tr(
      'Four times the points. Still hot.',
      '٤ أضعاف النقاط والكرك بعده حار.',
    )
  return tr(
    'Special delivery. Some assembly required.',
    'توصيل خاص. الكوب ناقص شوي.',
  )
}

function drawCard(canvas, art, r, region, code) {
  const c = canvas.getContext('2d'),
    ar = document.documentElement.lang === 'ar'
  const ink = '#10151a',
    paper = '#fff6e4',
    orange = '#ff7035'
  const type = (
    s,
    x,
    y,
    size,
    color = paper,
    wide = false,
    align = 'left',
    max = 940,
  ) => {
    c.fillStyle = color
    c.textAlign = align
    c.font = wide
      ? '600 ' + size + 'px Barlow, sans-serif'
      : 'italic 900 ' + size + 'px "Barlow Condensed", sans-serif'
    c.fillText(s, x, y, max)
    return c.measureText(s).width
  }
  const line = (x, y, w, h, color) => {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  }
  line(0, 0, 1080, 1350, ink)
  if (art.width > 0) {
    c.save()
    c.beginPath()
    c.rect(0, 102, 1080, 1000)
    c.clip()
    if (art.naturalWidth) c.drawImage(art, -586, 102, 1778, 1000)
    else {
      const zoom = Math.max(1080 / art.width, 1000 / art.height)
      const w = art.width * zoom,
        h = art.height * zoom
      c.drawImage(art, (1080 - w) / 2, 102 + (1000 - h) * 0.635, w, h)
    }
    const g = c.createLinearGradient(0, 101, 0, 1103)
    for (const [t, color] of [
      [0, ink],
      [0.17, '#10151acc'],
      [0.37, '#14151a22'],
      [0.59, '#10151a00'],
      [0.78, '#10151a2f'],
      [1, ink],
    ])
      g.addColorStop(t, color)
    line(0, 101, 1080, 1002, g)
    c.restore()
  }
  c.save()
  c.transform(1, 0, -0.28, 1, 0, 0)
  for (let i = 0; i < 3; i++) line(92 + i * 21, 67, 13, 44, orange)
  c.restore()
  type('SHAMAL', 140, 114, 69)
  type(
    r.delivery
      ? tr('KARAK   /   DELIVERY', 'توصيل الكرك')
      : tr('KARAK RUSH   /   60s', 'سباق الكرك   /   ٦٠ ث'),
    1014,
    111,
    ar ? 44 : 53,
    orange,
    false,
    'right',
    550,
  )
  line(66, 157, 948, 2, '#fff6e455')
  const points = r.score.toLocaleString('en-US')
  const len = type(points, 55, 388, 250, paper, false, 'left', 704)
  type(
    r.delivery ? tr('AED', 'د.إ') : tr('PTS', 'نقطة'),
    Math.min(len, 704) + 81,
    ar ? 361 : 386,
    ar ? 70 : 104,
    orange,
    false,
    'left',
    220,
  )
  type(
    region.toUpperCase() +
      '    /    ' +
      medalName(r.medal).toUpperCase() +
      '    /    ' +
      r.time.toFixed(1) +
      tr(' SEC', ' ث'),
    72,
    455,
    39,
    paper,
    true,
    'left',
    930,
  )
  const shade = c.createLinearGradient(0, 834, 0, 1102)
  shade.addColorStop(0, '#10151a00')
  shade.addColorStop(1, ink)
  line(0, 834, 1080, 269, shade)
  line(0, 791, 1080, 89, '#10151acf')
  type(quip(r), 66, 850, 40, '#ffd29c', true, 'left', 916)
  type(
    tr('BEAT MY SCORE', 'تحدَّ نتيجتي'),
    65,
    952,
    ar ? 55 : 57,
    paper,
    false,
    'left',
    660,
  )
  type(
    code,
    58,
    1068,
    Math.min(130, 950 / code.length),
    '#ffb666',
    false,
    'left',
    630,
  )
  const stamp = document.createElement('canvas')
  stamp.width = 288
  stamp.height = 312
  glass(stamp.getContext('2d'), r.delivery ? { tea: r.average / 100 } : r, true)
  c.drawImage(stamp, 749, 819, 264, 286)
  line(66, 1104, 948, 2, '#fff6e45a')
  const data = r.delivery
    ? [
        [tr('DELIVERIES', 'الطلبات'), String(r.delivered)],
        [tr('BEST STREAK', 'أفضل سلسلة'), String(r.bestStreak)],
        [tr('AVG. CUP', 'متوسط الكوب'), r.average + '%'],
      ]
    : [
        [tr('DISTANCE', 'المسافة'), r.metres + tr(' m', ' م')],
        [tr('BONUS', 'المكافأة'), '+' + r.bank],
        [tr('KARAK LEFT', 'الكرك المتبقي'), r.percent + '%'],
      ]
  data.forEach(([k, v], i) => {
    type(
      k,
      68 + i * 331,
      1180,
      34,
      i === 2 ? orange : '#e1d6cb',
      true,
      'left',
      283,
    )
    type(v, 64 + i * 331, 1280, 89, paper, false, 'left', 290)
  })
  line(0, 1336, 1080, 14, orange)
}

const paths = {
  share: 'M12 15V3m-5 5 5-5 5 5M5 12H3v9h18v-9h-2',
  save: 'M12 3v13m-5-5 5 5 5-5M4 17v4h16v-4',
  retry: 'M4 9a9 9 0 1 1 0 7M4 3v6h6',
  events: 'M10 5l-7 7 7 7M3 12h18',
  pass: 'M4 8h16l-4-4M20 16H4l4 4',
  clip: 'M3 5h12v14H3z M15 10l6-3v10l-6-3',
  link: 'M9 15l6-6m-2-4l2-2a4.24 4.24 0 0 1 6 6l-5 5a4.24 4.24 0 0 1-6 0m4-4a4.24 4.24 0 0 0-6 0l-5 5a4.24 4.24 0 0 0 6 6l2-2',
  copy: 'M9 8h11v13H9zM15 5V3H4v13h2',
}
// A fast retry can close the result screen between toBlob and the browser
// opening the URL. Keep a pending decode alive until it settles, without
// letting it replace the next score or hold on to its old canvas.
export function scoreImage(preview, img, blob) {
  const url = URL.createObjectURL(blob)
  let active = true,
    loading = true
  function settled() {
    loading = false
    img.onload = img.onerror = null
    if (!active) URL.revokeObjectURL(url)
    else if (img.naturalWidth) preview.replaceChildren(img)
  }
  img.onload = img.onerror = settled
  img.src = url
  return {
    url,
    clear() {
      if (!active) return
      active = false
      if (!loading) URL.revokeObjectURL(url)
    },
  }
}

export function results(finish, replay) {
  finish.classList.add('karak-end')
  finish.setAttribute('aria-label', tr('Karak result', 'نتيجة الكرك'))
  const art = new Image()
  art.src = window.shamalAsset('/field/liwa.webp')
  const stage = document.createElement('div'),
    controls = document.createElement('section')
  stage.className = 'k-stage'
  const frame = document.createElement('div')
  frame.className = 'k-art'
  const preview = document.createElement('div')
  preview.className = 'k-print'
  frame.append(preview)
  const kicker = document.createElement('div'),
    title = document.createElement('h2'),
    note = document.createElement('div')
  note.setAttribute('role', 'status')
  note.className = 'k-note'
  kicker.className = 'k-overline'
  const actions = document.createElement('div')
  actions.className = 'k-actions'
  const button = (icon, text, fn) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'k-' + icon
    b.innerHTML =
      '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="' +
      paths[icon] +
      '"/></svg>'
    b.append(text)
    b.onclick = fn
    actions.append(b)
    return b
  }
  let generation = 0,
    file,
    picture,
    caption,
    pending = false
  const options = document.createElement('div')
  options.className = 'k-networks'
  const links = ['WhatsApp', 'X'].map((s) => {
    const a = document.createElement('a')
    a.target = '_blank'
    a.rel = 'noopener noreferrer'
    a.referrerPolicy = 'no-referrer'
    a.textContent = s
    options.append(a)
    return a
  })
  const share = button('share', tr('Share', 'مشاركة'), async () => {
    if (pending) return
    const id = generation
    const data = { title: 'Shamal · Karak', text: caption }
    if (navigator.share) {
      pending = true
      try {
        if (file && navigator.canShare?.({ files: [file] })) data.files = [file]
        await navigator.share(data)
        return
      } catch (e) {
        if (e.name === 'AbortError' || generation !== id) return
      } finally {
        if (id === generation) pending = false
      }
    }
    options.hidden = !options.hidden
    share.setAttribute('aria-expanded', String(!options.hidden))
    if (!options.hidden) options.scrollIntoView({ block: 'nearest' })
  })
  const pass = button('pass', tr('Pass & play', 'لاعب آخر'), () => replay(true))
  const save = button('save', tr('Save image', 'حفظ الصورة'), () => {
    if (!picture) return
    const a = document.createElement('a')
    a.href = picture.url
    a.download = file.name
    document.body.append(a)
    a.click()
    a.remove()
    note.textContent = tr(
      'If the download is blocked, hold the image to save it.',
      'إذا تعذر التنزيل، اضغط مطولاً على الصورة لحفظها.',
    )
  })
  let game,
    link = ''
  const clip = button('clip', tr('Story clip', 'مقطع قصير'), () =>
    game?.postcard?.(clip),
  )
  async function toClipboard(text, message) {
    const id = generation
    try {
      await navigator.clipboard.writeText(text)
      if (id === generation) note.textContent = message
    } catch {
      if (id !== generation) return
      const field = document.createElement('textarea')
      field.readOnly = true
      field.value = text
      field.setAttribute('aria-label', tr('Score', 'النتيجة'))
      note.replaceChildren(field)
      field.select()
    }
  }
  const copy = button('copy', tr('Copy score', 'نسخ النتيجة'), () =>
    toClipboard(caption, tr('Score copied', 'تم نسخ النتيجة')),
  )
  options.append(copy)
  const linkText = tr('Copy challenge link', 'انسخ رابط التحدي')
  const rematch = button('link', '', () =>
    toClipboard(
      link,
      tr(
        'Link copied. Game access is still required.',
        'نُسخ الرابط. يلزم إذن الدخول للعبة.',
      ),
    ),
  )
  rematch.title = linkText
  rematch.setAttribute('aria-label', linkText)
  rematch.classList.add('k-tool')
  frame.append(rematch)
  const retry = button('retry', tr('Play again', 'العب مجدداً'), () =>
    replay(false),
  )
  button('events', tr('Events', 'الفعاليات'), () => location.reload())
  const recap = document.createElement('div')
  recap.className = 'k-recap'
  const math = document.createElement('strong'),
    coach = document.createElement('div')
  recap.append(math, coach)
  controls.append(kicker, title, recap, actions, options, note)
  stage.append(frame, controls)
  finish.replaceChildren(stage)
  function clear() {
    generation++
    finish.hidden = true
    picture?.clear()
    file = picture = null
    pending = false
    preview.replaceChildren()
  }
  function show(r, region, best, record, terrain, duel, g) {
    picture?.clear()
    file = picture = null
    game = g
    pass.hidden = !!r.delivery
    const film =
      typeof g?.postcard === 'function' && g.highlights?.duration >= 0.66
    save.classList.toggle('k-tool', film)
    save.title = tr('Save image', 'حفظ الصورة')
    save.setAttribute('aria-label', save.title)
    save.lastChild.nodeValue = film ? '' : save.title
    if (film) {
      frame.append(save)
      pass.after(clip)
    } else {
      clip.remove()
      pass.after(save)
    }
    const rival = duel.target
    const winner = duel.outcome(r.score)
    pass.lastChild.nodeValue =
      duel.turn === 2
        ? tr('Rematch', 'مباراة أخرى')
        : duel.turn === 1
          ? tr('Pass to P2', 'اللاعب الثاني')
          : tr('Pass & play', 'لاعب آخر')
    pass.title =
      duel.turn === 2
        ? tr('Start a new two-player match', 'ابدأ مباراة جديدة')
        : tr('Hand over the controls to player two', 'أعط التحكم للاعب الثاني')
    retry.lastChild.nodeValue = duel.turn
      ? tr('Play solo', 'لعب فردي')
      : tr('Play again', 'العب مجدداً')
    const id = ++generation
    const m = r.metres.toLocaleString('en-US'),
      empty = r.status === 'empty'
    const code = challengeCode(terrain, r.score, r)
    r.code = code
    // The social card shares a portable code by default. A separate button
    // explicitly copies the challenge URL on a hosted copy, with no tokens,
    // source query parameters or fragments.
    link = ''
    if (/^https?:$/.test(location.protocol)) {
      const url = new URL(location.origin + location.pathname)
      url.searchParams.set('mode', 'karak')
      url.searchParams.set('challenge', code)
      link = url.toString()
    }
    rematch.hidden = !link
    const score = r.score.toLocaleString('en-US')
    const rank = medalName(r.medal)
    const diff = rival == null ? 0 : r.score - rival
    const goal = r.rules.medals[r.medal]
    const outcome = empty
      ? tr(
          'Last drop at ' + r.time.toFixed(1) + 's',
          'آخر قطرة عند ' + r.time.toFixed(1) + ' ث',
        )
      : tr('60s with ' + r.percent + '% left', '٦٠ ث وبقي ' + r.percent + '٪')
    caption =
      quip(r) +
      '\n' +
      tr(
        'One glass, 60 seconds. I scored ' +
          score +
          ' pts in ' +
          region +
          ' (' +
          rank +
          '). ' +
          outcome +
          '!\n' +
          m +
          ' m + ' +
          r.bank +
          ' bonus. Can you beat me?\nShamal · Karak → Enter code ' +
          code +
          '  #KarakRush',
        'كوب واحد و٦٠ ثانية. سجلت ' +
          score +
          ' نقطة في ' +
          region +
          ' (' +
          rank +
          '). ' +
          outcome +
          '!\n' +
          m +
          ' م + ' +
          r.bank +
          ' مكافأة. هل تتفوق عليّ؟\nشمال · كرك ← أدخل الرمز ' +
          code +
          '  #تحدي_الكرك',
      )
    if (r.delivery)
      caption = tr(
        'Karak Rush · ' +
          score +
          ' AED in Mleiha\n' +
          r.delivered +
          (r.delivered === 1 ? ' delivery · ' : ' deliveries · ') +
          r.average +
          '% average cup\nCan you beat me? Enter ' +
          code +
          ' in Karak Rush. #KarakRush',
        'توصيل الكرك · ' +
          score +
          ' د.إ في مليحة\n' +
          'الطلبات ' +
          r.delivered +
          ' · متوسط الكوب ' +
          r.average +
          '٪\nهل تتجاوز نتيجتي؟ أدخل ' +
          code +
          ' في توصيل الكرك.',
      )
    r.caption = caption
    links[0].href = 'https://wa.me/?text=' + encodeURIComponent(caption)
    links[1].href =
      'https://twitter.com/intent/tweet?text=' + encodeURIComponent(caption)
    share.removeAttribute('aria-expanded')
    const verdict =
      rival != null
        ? diff > 0
          ? tr('Won by ' + diff, 'فزت بفارق ' + diff)
          : diff === 0
            ? tr('Tie · one more point!', 'تعادل · نقطة للفوز')
            : tr(1 - diff + ' pts to win', 1 - diff + ' نقطة للفوز')
        : record
          ? tr('New best', 'رقم جديد')
          : tr('Best ' + best, 'الأفضل ' + best)
    kicker.textContent =
      rank +
      '  /  ' +
      verdict +
      '  /  ' +
      (empty ? tr('Empty', 'فارغ') : tr('Time up', 'انتهى الوقت'))
    if (winner !== null) {
      kicker.textContent =
        tr(
          'P1  ' + duel.first + '    /    P2  ' + r.score + '    ·    ',
          'اللاعب ١  ' +
            duel.first +
            '    /    اللاعب ٢  ' +
            r.score +
            '    ·    ',
        ) +
        (winner === 0
          ? tr('Tie', 'تعادل')
          : tr('P' + winner + ' wins', 'فاز اللاعب ' + winner))
    } else if (duel.turn === 1)
      kicker.textContent = tr(
        'Pass to player 2 · Beat ' + r.score,
        'أعط الدور للاعب الثاني · تجاوز ' + r.score,
      )
    title.textContent = score + tr(' pts', ' نقطة')
    math.textContent = tr(
      m + ' m + ' + r.bank + ' saved · ' + r.lost + ' lost',
      m + ' م + ' + r.bank + ' محفوظة · ' + r.lost + ' ضائعة',
    )
    const why = r.topCause
    coach.textContent = why
      ? causeName(why) + ' −' + r.losses[why] + '%  ·  ' + suggestion(why)
      : tr('No spills! ', 'بلا انسكاب! ') +
        (goal
          ? tr(
              goal - r.score + ' more points for ',
              goal - r.score + ' نقطة إلى ',
            ) + medalName(r.medal + 1)
          : tr('Can you bank a bigger bonus?', 'هل يمكنك حفظ مكافأة أكبر؟'))
    if (r.delivery) {
      kicker.textContent =
        quip(r) +
        ' · ' +
        (r.daily
          ? tr('Daily best ', 'أفضل نتيجة اليوم ')
          : tr('Best ', 'الأفضل ')) +
        best +
        tr(' AED', ' د.إ')
      title.textContent = score + tr(' AED', ' د.إ')
      math.textContent = tr(
        r.delivered +
          (r.delivered === 1 ? ' delivery · ' : ' deliveries · ') +
          r.average +
          '% average cup',
        'الطلبات ' + r.delivered + ' · متوسط الكوب ' + r.average + '٪',
      )
      coach.textContent =
        rival !== null
          ? tr('Target ', 'الهدف ') +
            rival +
            tr(' AED', ' د.إ') +
            ' · ' +
            (diff > 0 ? '+' : '') +
            diff
          : !r.delivered
            ? tr(
                'Follow the arrow into the gold ring.',
                'اتبع السهم إلى الحلقة الذهبية.',
              )
            : tr(
                'Best streak ' +
                  r.bestStreak +
                  ' · Spills −' +
                  r.spillCost +
                  ' AED',
                'أفضل سلسلة ' +
                  r.bestStreak +
                  ' · خسارة الانسكاب ' +
                  r.spillCost +
                  ' د.إ',
              )
    }
    note.textContent = ''
    options.hidden = true
    save.disabled = share.disabled = true
    finish.hidden = false
    finish.scrollTop = 0
    const firstButton = duel.turn ? pass : retry
    firstButton.focus({ preventScroll: true })
    const canvas = document.createElement('canvas')
    canvas.width = 1080
    canvas.height = 1350
    canvas.setAttribute('role', 'img')
    canvas.setAttribute('aria-label', caption)
    drawCard(canvas, finishImage(g, art), r, region, code)
    preview.replaceChildren(canvas)
    function done(blob) {
      if (id !== generation) return
      share.disabled = false
      if (!blob) {
        note.textContent = tr('Share your score as text.', 'شارك نتيجتك كنص.')
        return
      }
      const name = r.delivery
        ? 'Shamal-Delivery-' + code + '.png'
        : 'Shamal-Karak-' + code + '-' + r.metres + 'm.png'
      file =
        typeof File === 'function'
          ? new File([blob], name, { type: 'image/png' })
          : Object.assign(blob, { name })
      const img = new Image()
      img.alt = caption
      picture = scoreImage(preview, img, blob)
      save.disabled = false
    }
    try {
      canvas.toBlob(done, 'image/png')
    } catch {
      done(null)
    }
  }
  return { clear, show }
}
