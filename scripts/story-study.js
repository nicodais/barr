;() => {
  const pause = (ms) => new Promise((r) => setTimeout(r, ms))
  const g = game
  window.stage = async (name) => {
    const run = g.karak.run
    if (name === 'ready') {
      if (!run.day || run.status !== 'ready')
        throw Error('Missing daily challenge ' + run.day)
      return [
        run.day,
        Desert.daily?.region,
        g.settings.vehicle.body,
        run.status,
      ]
    }
    if (name === 'drive') {
      drive(73, 0.94, 0.01)
      drive(22, 0.88, -0.15)
      if (run.time < 2 || g.highlights.duration < 1)
        throw Error('Did not start ' + run.time)
      return [run.score, run.time, g.highlights.duration, run.percent]
    }
    if (name === 'result') {
      run.time = 59.94
      drive(6)
      if (g.finish.element.hidden || !run.code || !run.caption)
        throw Error('No results ' + run.status)
      return [run.status, run.code, run.caption]
    }
    if (name === 'story') {
      const b = document.querySelector('.k-clip')
      if (!b) throw Error('Story capture unavailable')
      b.click()
      const a = document.querySelector('.review-save a')
      for (let i = 0; i < 36 && !a.href; i++) {
        await window.liveFrame(() => drive(1))
        await pause(210)
      }
      for (let j = 0; j < 160 && !a.href; j++) await pause(80)
      if (!a.href)
        throw Error(
          'Export failed ' +
            document.querySelector('.review-status').textContent,
        )
      const video = document.createElement('video')
      video.muted = true
      await new Promise((resolve, reject) => {
        video.onloadeddata = resolve
        video.onerror = () => reject(Error('Decode error'))
        video.src = a.href
        video.load()
      })
      if (video.videoWidth * 16 !== video.videoHeight * 9)
        throw Error('Incorrect clip aspect')
      const info = [a.download, video.videoWidth, video.videoHeight]
      document.querySelector('.review-exit').click()
      drive(2)
      if (g.finish.element.hidden || g.highlights.active)
        throw Error('Results not restored')
      return info
    }
  }
}
