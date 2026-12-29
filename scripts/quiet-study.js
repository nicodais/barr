// Exercise the old radio triggers and collect a landmark on a live drive.
;() => {
  window.stage = () => {
    const g = game
    drive(440, 0.5)
    if (g.director || g.subtitles || document.querySelector('.radio'))
      throw Error('Unexpected radio commentary')
    const previous = g.progress.discovered.size
    g.placeOnCourse(-575, -170, 0, 0)
    drive(5)
    if (!g.progress.discovered.has('falaj'))
      throw Error('Old Falaj not recorded')
    return { previous, now: g.progress.discovered.size, poi: g.activePoi }
  }
}
