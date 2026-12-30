import { glass } from './karak-glass.js'
// Use the strongest recent save or spill. The last frame stays in the
// clip whenever possible so a short time-out or empty cup reads clearly.
export function storyCut(history, run) {
  let peak = -1,
    at = history.to
  for (let i = 0; i < history.count; i++) {
    const f = history.frame(i),
      r = f.cup
    if (!r) continue
    const weight =
      0.64 * (r.splash || 0) +
      0.38 * (r.crest || 0) +
      Math.abs(r.surge || 0) * 0.27 +
      (f.telemetry.speedKph || 0) / 260 +
      0.045 * (f.time - history.from)
    if (weight > peak) {
      peak = weight
      at = f.time
    }
  }
  const to = Math.min(history.to, Math.max(history.from + 6, at + 2.2))
  const from = Math.max(history.from, to - 6)
  return {
    from,
    to,
    pace: 1,
    story: {
      code: run.code,
      delivery: run.delivery,
      score: run.score,
      caption: (run.caption || '').split('\n')[0],
      percent: run.percent,
    },
  }
}
export function storyArt(target, image, frame, place, story) {
  const c = target.ctx,
    unit = target.canvas.width / 540
  c.save()
  c.scale(unit, unit)
  const w = image.width,
    h = image.height
  const width = Math.min(w, h * 0.866),
    height = Math.min(h, width / 0.5625)
  const top = height === h && width > h * 0.565 ? 122 : 0,
    bottom = top ? 746 : 960
  const sw = Math.min(width, (height * 540) / (bottom - top)),
    sh = Math.min(height, (sw * (bottom - top)) / 540)
  c.fillStyle = '#151313'
  c.fillRect(0, 0, 540, 960)
  c.drawImage(
    image,
    (w - sw) / 2,
    Math.max(0, (h - sh) * 0.61),
    sw,
    sh,
    0,
    top,
    540,
    bottom - top,
  )
  const grad = c.createLinearGradient(0, top, 0, bottom)
  grad.addColorStop(0, 'rgba(14,12,11,' + (top ? 1 : 0.9) + ')')
  grad.addColorStop(0.31, 'rgba(14,12,11,0)')
  grad.addColorStop(0.62, 'rgba(14,12,11,0)')
  grad.addColorStop(1, 'rgba(21,19,19,' + (top ? 1 : 0.97) + ')')
  c.fillStyle = grad
  c.fillRect(0, top, 540, bottom - top)
  function label(s, x, y, size, ink = '#fff8ed', limit = 466) {
    c.font = 'italic 900 ' + size + 'px Barlow, system-ui'
    c.fillStyle = ink
    c.fillText(s, x, y, limit)
  }
  const orange = '#ff8042'
  c.direction = 'ltr'
  c.textAlign = 'left'
  label('SHAMAL', 32, 67, 42)
  label('KARAK    /    ' + place.toUpperCase(), 34, 96, 19, orange, 320)
  const r = frame.cup
  if (r) {
    if (!target.tea) {
      const a = document.createElement('canvas')
      a.width = 192
      a.height = 208
      target.tea = a.getContext('2d')
    }
    glass(target.tea, r, r.reduced)
    c.drawImage(target.tea.canvas, 398, 20, 115, 125)
    label(
      r.score.toLocaleString('en-US') + (story.delivery ? ' AED' : ' PTS'),
      32,
      153,
      42,
    )
    label(
      Math.round(frame.telemetry.speedKph) +
        ' KM/H   ·   ' +
        r.percent +
        '%   ·   ' +
        Math.max(0, r.left ?? 60 - r.time).toFixed(1) +
        ' s',
      34,
      183,
      22,
    )
  }
  c.textAlign = 'center'
  label(story.caption, 270, 749, 24, '#ffe0c4')
  label(
    story.score.toLocaleString('en-US') + (story.delivery ? ' AED' : ' PTS'),
    270,
    820,
    63,
  )
  c.fillStyle = orange
  c.fillRect(90, 850, 360, 53)
  label('BEAT ME   /   ' + story.code, 270, 886, 26, '#19120d', 327)
  c.restore()
}
