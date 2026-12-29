;() => {
  const g = game,
    r = g.expedition.run,
    c = r.course
  let steps = 0,
    top = 0,
    status = []
  function aim() {
    const v = g.vehicle.telemetry,
      p = g.curPos
    let speed = v.speedKph
    const yaw = Math.atan2(g.forward.x, g.forward.z)
    const look = Math.max(12, Math.min(51, v.speed * 1.18))
    const q = c.point(Math.min(r.target.s + 7, r.s + look))
    const diff = Math.atan2(q.x - p.x, q.z - p.z) - yaw
    const angle = Math.atan2(Math.sin(diff), Math.cos(diff))
    const delta = Math.atan2(Math.sin(q.yaw - yaw), Math.cos(q.yaw - yaw))
    const target =
      c.id === 'moreeb'
        ? 190
        : Math.max(
            56,
            (c.id === 'storm'
              ? 126
              : c.id === 'quarter'
                ? 110
                : c.id === 'canyon'
                  ? 82
                  : 96) -
              Math.abs(delta) * 60,
          )
    const steer = Math.max(
      -1,
      Math.min(1, angle * 1.7 - 0.21 * (v.yawRate || 0)),
    )
    drive(
      1,
      speed > target ? 0 : 1,
      steer,
      Math.min(0.7, Math.max(0, (speed - target - 5) / 36)),
    )
    top = Math.max(top, v.speedKph)
    steps++
    if (steps % 60 === 0)
      status.push(
        [r.s, p.y, c.side(p.x, p.z), speed, r.penalty, r.index].map(Math.round),
      )
  }
  function go(n) {
    for (let i = 0; i < n && !r.done; i++) aim()
    return [
      r.index,
      r.s.toFixed(1),
      top.toFixed(),
      r.elapsed.toFixed(1),
      r.penalty,
      r.fuel.toFixed(),
      r.fail,
    ]
  }
  window.stage = (name) => {
    if (name === 'start')
      return [
        c.id,
        g.curPos.toArray(),
        c.point(0),
        g.settings.vehicle.body,
        r.started,
      ]
    if (name === 'climb') return go(145)
    if (name === 'mid') return go(230)
    if (name === 'top') return go(170)
    if (name === 'finish') {
      let a = go(3000)
      if (!r.done || r.fail || g.finish.element.hidden)
        throw Error(
          'Event ' + c.id + ' ' + JSON.stringify([a, status.slice(-12)]),
        )
      return [a, status.slice(-9), r.medal]
    }
    if (name==='review'){
      const watch=g.finish.element.querySelectorAll('.finish-actions button')[1]
      if(!watch||!r.done)throw Error('No film action at finish')
      watch.click()
      drive(6)
      if(!g.highlights.active)throw Error('No expedition replay')
      g.highlights.close()
      drive(2)
      if(g.finish.element.hidden||!g.paused)throw Error('Lost result after review')
      return 'returned to results'
    }
    if (name === 'retry') {
      g.finish.element.querySelector('.finish-actions button').click()
      drive(20)
      drive(4, 1)
      if (
        r.index ||
        r.penalty ||
        r.elapsed > 1 ||
        r.done ||
        !g.finish.element.hidden
      )
        throw Error('Failed reset')
      return ['Retry', ...go(22)]
    }
    if (name === 'pace') {
      const note=document.querySelector('.trail-brief')
      for(let i=0;i<560&&!r.index;i++)aim()
      if(!r.index || note.hidden || !note.textContent.includes(' s') ||
         !document.querySelector('.expedition-pace')?.textContent.includes('·'))
        throw Error('No comparison on rematch: '+note.textContent)
      return note.textContent
    }
    if (name === 'rescue') {
      const p = c.point(26, 1.8 * c.width)
      g.placeOnCourse(p.x, p.z, p.yaw, 0)
      drive(32, 0.63)
      if (Math.abs(c.side(g.curPos.x, g.curPos.z)) > c.width || !r.penalty)
        throw Error('Failed recovery')
      return ['Recovered', ...go(12)]
    }
  }
}
