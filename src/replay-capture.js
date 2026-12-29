import { storyArt } from './story.js'
import { glass } from './karak-glass.js'
import { timeText } from './sprint.js'
import { frameCopy } from './frame-copy.js'
// Encode only after the driver requests it. No continuous capture stream,
// downloaded music, uploads, or decoded video buffers in the driving loop.
export function recorderType() {
  if (
    !globalThis.MediaRecorder?.isTypeSupported ||
    !HTMLCanvasElement.prototype.captureStream
  )
    return ''
  return (
    [
      'video/mp4;codecs=avc1.42E01E',
      'video/webm;codecs=vp8',
      'video/mp4',
      'video/webm',
    ].find((t) => MediaRecorder.isTypeSupported(t)) || ''
  )
}
function surface(source, limit) {
  const canvas = document.createElement('canvas')
  const scale = Math.min(1, limit / Math.max(source.width, source.height))
  canvas.width = 2 * Math.max(1, Math.floor((source.width * scale) / 2))
  canvas.height = 2 * Math.max(1, Math.floor((source.height * scale) / 2))
  const ctx = canvas.getContext('2d', { alpha: false })
  if (!ctx) throw Error('2D canvas unavailable')
  return { canvas, ctx }
}
export function frameArt(target, source, frame, place, score) {
  const w = target.canvas.width,
    h = target.canvas.height,
    c = target.ctx
  c.drawImage(source, 0, 0, w, h)
  const scale = Math.min(w / 400, h / 290)
  const edge = Math.floor(16 * scale)
  const shade = c.createLinearGradient(0, h - 65 * scale, 0, h)
  shade.addColorStop(0, 'rgba(10,8,6,0)')
  shade.addColorStop(1, 'rgba(8,6,5,.86)')
  c.fillStyle = shade
  c.fillRect(0, h - 65 * scale, w, 65 * scale)
  c.direction = 'ltr'
  c.textAlign = 'left'
  c.fillStyle = '#ff6c32'
  c.save()
  c.translate(edge + 1, h - edge - 21 * scale)
  c.transform(1, 0, -0.23, 1, 0, 0)
  c.fillRect(0, 0, 4 * scale, 20 * scale)
  c.fillRect(6 * scale, 0, 2 * scale, 20 * scale)
  c.restore()
  c.fillStyle = '#fff'
  c.font = 'italic 900 ' + 26 * scale + 'px Barlow, sans-serif'
  c.fillText('SHAMAL', edge + 14 * scale, h - edge, 118 * scale)
  c.textAlign = 'right'
  c.font = '700 ' + 12 * scale + 'px Barlow, sans-serif'
  c.fillText(
    place.toUpperCase() +
      '   /   ' +
      Math.round(frame.telemetry.speedKph) +
      ' KM/H',
    w - edge,
    h - edge - 2 * scale,
    w * 0.49,
  )
  const cup = frame.cup
  if (cup) {
    if (!target.tea) {
      const canvas = document.createElement('canvas')
      canvas.width = 192
      canvas.height = 208
      target.tea = canvas.getContext('2d')
    }
    const top = c.createLinearGradient(0, 0, 0, 95 * scale)
    top.addColorStop(0, 'rgba(10,7,5,.81)')
    top.addColorStop(1, 'rgba(10,7,5,0)')
    c.fillStyle = top
    c.fillRect(0, 0, w, 95 * scale)
    glass(target.tea, cup, cup.reduced)
    c.drawImage(
      target.tea.canvas,
      edge - 7 * scale,
      edge - 7 * scale,
      57 * scale,
      62 * scale,
    )
    c.textAlign = 'left'
    c.fillStyle = '#ffca8c'
    c.font = 'italic 900 ' + 20 * scale + 'px Barlow, sans-serif'
    c.fillText(
      cup.score.toLocaleString('en-US') + ' PTS',
      edge + 52 * scale,
      edge + 20 * scale,
    )
    c.font = '700 ' + 13 * scale + 'px Barlow, sans-serif'
    c.fillStyle = '#fff'
    c.fillText(
      'KARAK  ' +
        cup.percent +
        '%   /   ' +
        Math.max(0, 60 - cup.time).toFixed(1) +
        ' S',
      edge + 52 * scale,
      edge + 38 * scale,
    )
    if (frame.code) {
      c.textAlign = 'right'
      c.fillText('BEAT MY SCORE', w - edge, edge + 12 * scale)
      c.font = 'italic 900 ' + 22 * scale + 'px Barlow, sans-serif'
      c.fillStyle = '#ffca8c'
      c.fillText(frame.code, w - edge, edge + 36 * scale)
    }
  } else if (frame.sprint) {
    c.fillStyle = '#ffc080'
    c.font = 'italic 900 ' + 17 * scale + 'px Barlow, sans-serif'
    c.fillText(
      (frame.sprint.points != null
        ? frame.sprint.points + ' PTS'
        : frame.sprint.index + ' / ' + frame.sprint.total) +
        '   ' +
        timeText(frame.sprint.time),
      w - edge,
      h - edge - 18 * scale,
      w * 0.58,
    )
  } else if (frame.wheelIndex != null) {
    c.fillStyle = '#ffc080'
    c.font = 'italic 900 ' + 17 * scale + 'px Barlow, sans-serif'
    c.fillText(
      frame.wheelDepth == null
        ? 'IN AIR'
        : 'SINK   ' + frame.wheelDepth + ' MM',
      w - edge,
      h - edge - 18 * scale,
    )
  } else if (score) {
    c.fillStyle = '#ffc080'
    c.font = 'italic 900 ' + 18 * scale + 'px Barlow, sans-serif'
    c.fillText(
      score.toLocaleString('en-US') + ' PTS',
      w - edge,
      h - edge - 18 * scale,
    )
  }
}
export async function snapshot(source, frame, place, score, renderer) {
  const target = surface(source, 2048)
  const copy = frameCopy(source, renderer)
  let image
  try {
    image = await copy.pixels()
    frameArt(target, image, frame, place, score)
    const blob = await new Promise((resolve) =>
      target.canvas.toBlob(resolve, 'image/jpeg', 0.95),
    )
    if (!blob?.size) throw Error('Snapshot unavailable')
    return blob
  } finally {
    image?.close?.()
    copy.release()
    target.canvas.width = target.canvas.height = 1
  }
}
export function captureMovie(source, mime, end, onError, renderer, story) {
  const copy = frameCopy(source, renderer)
  let target, stream, recorder
  let parts = [],
    running = false,
    canceled = false,
    size = 0,
    pending = false,
    stopping = false
  const release = () => {
    stream?.getTracks().forEach((t) => t.stop())
    copy.release()
    if (target) target.canvas.width = target.canvas.height = 1
    target = null
  }
  const fail = () => {
    if (canceled) return
    canceled = true
    running = false
    parts = []
    release()
    onError()
  }
  function stop() {
    if (!running) return
    running = false
    if (recorder.state === 'inactive') {
      if (canceled) release()
      else fail()
      return
    }
    try {
      recorder.stop()
    } catch {
      if (canceled) release()
      else fail()
    }
  }
  try {
    target = surface(
      source,
      window.matchMedia('(pointer: coarse)').matches ? 920 : 1280,
    )
    if (story) {
      const unit = window.matchMedia('(pointer: coarse)').matches ? 60 : 80
      target.canvas.width = unit * 9
      target.canvas.height = unit * 16
    }
    stream = target.canvas.captureStream(30)
    recorder = new MediaRecorder(stream, {
      mimeType: mime,
      videoBitsPerSecond: 4_500_000,
    })
    recorder.onerror = fail
    recorder.ondataavailable = (e) => {
      if (canceled || !e.data?.size) return
      size += e.data.size
      if (size > 12 * 1024 * 1024) return fail()
      parts.push(e.data)
    }
    recorder.onstop = () => {
      running = false
      release()
      if (canceled) return
      if (!parts.length) return fail()
      const data = new Blob(parts, { type: mime.split(';')[0] })
      parts = []
      end(data)
    }
    running = true
  } catch {
    fail()
    return null
  }
  const telemetry = { speedKph: 0 }
  const captured = { telemetry }
  let last = -Infinity
  return {
    async push(frame, place, score, lastFrame = false) {
      if (!running || canceled || pending || stopping) return
      const now = performance.now()
      if (now - last < 30 && !lastFrame) return
      last = now
      pending = true
      telemetry.speedKph = frame.telemetry.speedKph
      captured.code = frame.code
      captured.wheelIndex = frame.wheelIndex
      captured.wheelDepth = frame.wheelDepth
      if (frame.cup) Object.assign((captured.cup ??= {}), frame.cup)
      if (frame.sprint) Object.assign((captured.sprint ??= {}), frame.sprint)
      let image
      try {
        image = await copy.pixels()
        if (!canceled) {
          if (story) storyArt(target, image, captured, place, story)
          else frameArt(target, image, captured, place, score)
          if (recorder.state === 'inactive') {
            recorder.start(500)
            stream.getVideoTracks()[0]?.requestFrame?.()
          }
        }
      } catch {
        fail()
      } finally {
        image?.close?.()
        pending = false
        if (stopping) stop()
      }
    },
    stop(cancel = false) {
      stopping = true
      if (cancel) {
        canceled = true
        parts = []
      }
      if (!pending || canceled) stop()
    },
  }
}
