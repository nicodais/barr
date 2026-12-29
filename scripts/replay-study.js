;() => {
  const g = game,
    panel = document.querySelector('.review')
  const $ = (s) => panel.querySelector(s)
  let start, fine, coarse, reference, replay
  const bed = g.terrain.surface,
    u = g.terrain.sand
  const readFine = () => u.uTreadField.value.image.data
  const readCoarse = () => u.uContactMap.value.image.data
  function copy() {
    return [
      readFine(),
      readCoarse(),
      ...['position', 'normal', 'color'].map(
        (k) => bed.mesh.geometry.attributes[k].array,
      ),
    ].map((a) => a.slice())
  }
  function same(a, b) {
    return a.every(
      (row, i) =>
        row.length === b[i].length && row.every((x, j) => x === b[i][j]),
    )
  }
  function validate(image) {
    const canvas = document.createElement('canvas')
    canvas.width = 104
    canvas.height = 64
    const ctx = canvas.getContext('2d')
    ctx.drawImage(image, 0, 0, 104, 64)
    // Ignore any markings in the bottom third. A black capture can
    // still have a plausible file size because of the race graphics.
    const rgba = ctx.getImageData(0, 0, 104, 40).data
    let low = 255,
      high = 0,
      sum = 0
    for (let i = 0; i < rgba.length; i += 4) {
      low = Math.min(low, rgba[i])
      high = Math.max(high, rgba[i])
      sum += rgba[i]
    }
    if (high - low < 18 || (sum * 4) / rgba.length < 9)
      throw Error('Blank game image ' + [low, high, sum])
    return [low, high, Math.round((sum * 4) / rgba.length)]
  }
  function digest() {
    return JSON.stringify([
      g.curPos.toArray(),
      g.renderPos.toArray(),
      g.renderQuat.toArray(),
      g.view.root.position.toArray(),
      g.view.root.quaternion.toArray(),
      g.view.wheels.map((w) => [
        ...w.position.toArray(),
        w.rotation.y,
        w.userData.spin.rotation.x,
      ]),
      g.sandFilm?.toArray(),
      g.vehicle.body.translation(),
      g.vehicle.body.linvel(),
      g.terrain.surface.time,
      g.skillLine.points,
      g.terrain.surface.marks.size,
      u.uPatchArea.value.toArray(),
      u.uTreadBox.value.toArray(),
      bed.cx,
      bed.cz,
      bed.cutLog.count,
      bed.mesh.visible,
    ])
  }
  const scrub = (pct) => {
    const slider = $('input')
    slider.value = pct
    slider.dispatchEvent(new Event('input'))
    drive(1)
  }
  window.stage = async (name) => {
    if (name === 'drive') {
      drive(65, 1)
      drive(14, 0.95, -0.63, 0, 0.55)
      drive(9, 0.89, 0.22)
      drive(60, 1)
      start = digest()
      fine = readFine()
      coarse = readCoarse()
      reference = copy()
      if (g.highlights.duration < 4)
        throw Error('Rec length ' + g.highlights.duration)
    }
    if (name === 'menu') {
      g.menu.toggle()
      drive(2)
    }
    if (name === 'open') {
      if (!g.menu.isOpen) g.menu.toggle()
      drive(2)
      document.querySelector('.run-replay').click()
      drive(3)
      if (!g.highlights.active) throw Error('Did not enter replay')
      scrub(738)
    }
    if (
      name === 'side' ||
      name === 'aerial' ||
      name === 'bonnet' ||
      name === 'chase'
    ) {
      $('.review-camera').click()
      drive(1)
    }
    if (name === 'rut' || name === 'again') {
      scrub(572)
      if (!bed.mesh.visible || !u.uTreadBox.value.w || !u.uPatchArea.value.w)
        throw Error('Replay patch is hidden')
      if (readFine() === fine || readCoarse() === coarse)
        throw Error('Borrowing live pixels')
      if (!readFine().some((x, i) => i % 4 === 0 && x < 105))
        throw Error('Missing replay tread')
      if (name === 'rut') replay = copy()
      else if (!same(replay, copy())) throw Error('Rewind left marks in replay')
    }
    if (name === 'air') scrub(981)
    if (name === 'sand') scrub(861)
    if (name === 'pause') {
      scrub(690)
      $('.review-pace').click()
      $('.review-play').click()
      drive(13)
      $('.review-play').click()
    }
    if (name === 'wheel') {
      for (let k = 0; k < 6 && g.highlights.state.wheelIndex == null; k++) {
        $('.review-camera').click()
        drive(1)
      }
      if (g.highlights.state.wheelIndex == null)
        throw Error('Could not reach the wheel')
      scrub(512)
    }
    if (name === 'quarter') {
      scrub(512)
      for (
        let k = 0;
        k < 3 && !$('.review-pace').textContent.includes('0.25');
        k++
      ) {
        $('.review-pace').click()
        drive(1)
      }
      const slider = $('input')
      const span =
        parseFloat(slider.style.getPropertyValue('--cut-right')) -
        parseFloat(slider.style.getPropertyValue('--cut-left'))
      if (
        !slider.classList.contains('review-cut') ||
        Math.abs(span * g.highlights.duration - 200) > 0.21
      )
        throw Error('Bad clip span ' + span)
      return [
        slider.getAttribute('aria-valuetext'),
        g.highlights.state.wheelDepth,
        span,
      ]
    }
    if (name === 'snap') {
      await window.liveFrame(() => {
        $('.review-snap').click()
        drive(1)
      })
      for (let i = 0; i < 50 && !$('.review-save a').href; i++)
        await new Promise((r) => setTimeout(r, 50))
      const blob = await (await fetch($('.review-save a').href)).blob()
      if (blob.type !== 'image/jpeg' || blob.size < 5000)
        throw Error('Empty replay shot ' + blob.size)
      const pixels = validate(await createImageBitmap(blob))
      $('.review-back').click()
      return [blob.size, blob.type, pixels]
    }
    if (name === 'photo') {
      let picture
      await window.liveFrame(() => {
        Desert.draw()
        picture = g.photo.capture()
      })
      const blob = await picture
      if (!blob || blob.type !== 'image/png') throw Error('No photo from game')
      return [blob.size, validate(await createImageBitmap(blob))]
    }
    if (name === 'clip' || name === 'slow') {
      const before = Number($('input').value),
        pace = parseFloat($('.review-pace').textContent)
      if (name === 'slow' && pace !== 0.25)
        throw Error('Expected quarter speed')
      if ($('.review-film').hidden) return 'No encoder in this browser'
      await window.liveFrame(() => {
        $('.review-film').click()
        drive(1)
      })
      const lo = Number($('input').value)
      for (let i = 0; i < 34 && !$('.review-save a').href; i++) {
        await new Promise((r) => setTimeout(r, 230))
        await window.liveFrame(() => {
          drive(1)
        })
      }
      for (let i = 0; i < 130 && !$('.review-save a').href; i++)
        await new Promise((r) => setTimeout(r, 50))
      const url = $('.review-save a').href
      if (!url) throw Error('Missing clip ' + $('.review-status').textContent)
      const video = document.createElement('video')
      video.muted = true
      video.src = url
      await Promise.race([
        video.play(),
        new Promise((_, reject) =>
          setTimeout(() => reject(Error('Clip did not play')), 6000),
        ),
      ])
      await new Promise((r) => setTimeout(r, 260))
      const pixels = validate(video)
      video.pause()
      const blob = await (await fetch(url)).blob()
      $('.review-back').click()
      const hi = Number($('input').value),
        span = ((hi - lo) * g.highlights.duration) / 1000
      if (
        Math.abs(span - Math.min(g.highlights.duration, pace * 8)) > 0.01 ||
        before > hi ||
        before < lo
      )
        throw Error(
          'Clip ignored selected frame ' +
            [lo, hi, before, span, pace, g.highlights.duration],
        )
      return [blob.size, blob.type, pixels, lo, hi, span]
    }
    if (name === 'close') {
      $('.review-exit').click()
      drive(2)
      if (
        readFine() !== fine ||
        readCoarse() !== coarse ||
        !same(reference, copy())
      )
        throw Error('Live map or geometry changed')
      if (g.highlights.active || digest() !== start)
        throw Error('Replay changed world state ' + digest() + ' vs ' + start)
    }
    if (name === 'resume') {
      if (g.menu.isOpen) g.menu.toggle()
      drive(21, 1)
      if (g.paused || start === digest()) throw Error('Did not leave pause')
    }
    if (name === 'stress') {
      const before = digest()
      reference = copy()
      for (let i = 0; i < 12; i++) {
        g.menu.toggle()
        drive(2)
        document.querySelector('.run-replay').click()
        drive(2)
        if (!g.highlights.active) throw Error('Replay unavailable')
        for (let j = 0; j < 4; j++) {
          $('.review-camera').click()
          scrub((i * 377 + j * 234) % 999)
        }
        $('.review-exit').click()
        drive(1)
        if (!same(reference, copy()) || digest() !== before)
          throw Error('Replay did not restore transforms')
        if (i < 11) g.menu.toggle()
      }
    }
    return [
      g.highlights.active,
      g.highlights.duration,
      g.paused,
      $('.review-camera').textContent,
      $('.review-clock').textContent,
      panel.scrollWidth,
      innerWidth,
    ]
  }
}
