() => {
  const g = game,
    $ = (s) => document.querySelector(s)
  const demand = (ok, msg) => {
    if (!ok) throw Error(msg)
  }
  const seek = (p) => {
    const slider = $('.review input')
    slider.value = p
    slider.dispatchEvent(new Event('input'))
    drive(1)
  }
  let start
  window.stage = async (name) => {
    const run = g.karak.run
    if (name === 'roll') {
      drive(75, 1)
      drive(12, 0.85, -0.39)
      demand(
        run.status === 'running' && g.highlights.duration > 2,
        'No footage',
      )
    }
    if (name === 'pause') {
      g.menu.toggle()
      drive(2)
      start = run.time
      $('.run-replay').click()
      drive(30)
      demand(g.highlights.active && g.highlights.state.cup, 'No glass')
      demand(start === run.time, 'Elapsed time during replay')
    }
    if (name === 'continue') {
      $('.review-exit').click()
      drive(6)
      demand(g.menu.isOpen, 'Did not return to pause')
      g.menu.toggle()
      drive(4, 1)
      demand(run.time > start && run.time - start < 0.18, 'Pause time in clock')
    }
    if (name === 'finish') {
      run.time = 59.61
      drive(22, 0.75)
      drive(3)
      demand(
        run.status === 'timeout' && !$('.k-watch').hidden,
        'Result missing replay',
      )
    }
    if (name === 'empty') {
      run.tea = 0.08
      run.spill(0.14, 'turn')
      drive(3, 0.6)
      demand(
        run.status === 'empty' && !$('.k-watch').hidden,
        'No replay for last spill',
      )
    }
    if (name === 'review') {
      $('.k-watch').click()
      drive(4)
      demand(g.highlights.active, 'Did not enter replay')
      $('.review-camera').click()
      seek(663)
    }
    if (name === 'last') {
      seek(1000)
      const p = g.highlights.state
      demand(
        p.cup.score === run.score &&
          p.cup.time === run.time &&
          p.cup.percent === run.percent &&
          p.code.endsWith('-' + run.score),
        'Mismatch ' + JSON.stringify([p.cup, p.code, run.time]),
      )
    }
    if (name === 'snap') {
      await window.liveFrame(() => {
        $('.review-snap').click()
        drive(1)
      })
      for (let i = 0; i < 50 && !$('.review-save a').href; i++)
        await new Promise((r) => setTimeout(r, 50))
      const a = $('.review-save a')
      demand(a.href && a.download.includes(g.karak.region), 'No photo')
      const blob = await (await fetch(a.href)).blob()
      demand(blob.size > 4000, 'Small photo ' + blob.size)
      return [blob.type, blob.size, a.download]
    }
    if (name === 'back') {
      $('.review-exit').click()
      drive(4)
      demand(
        !g.highlights.active && !g.finish.element.hidden && !g.menu.isOpen,
        'Results lost',
      )
    }
    if (name === 'retry') {
      $('.k-retry').click()
      drive(4)
      demand(
        g.highlights.duration === 0 &&
          g.karak.run.status === 'ready' &&
          $('.k-watch').hidden,
        'Retry leaked',
      )
    }
    return [
      g.karak.region,
      g.karak.run.status,
      run.time.toFixed(2),
      g.highlights.duration.toFixed(2),
      g.highlights.active,
      g.highlights.state?.cup?.score,
      g.highlights.state?.code,
      $('.review-tea').innerText,
    ]
  }
}
