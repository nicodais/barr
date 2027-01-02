// Injected by launch-study.py only. Record API submission time, never
// gl.finish() or a readback. A frame gap includes browser scheduling.
window.launchProfile = (g, d) => {
  const r = g.rig.renderer,
    t = g.terrain
  let stats, lastEnd, current
  function begin(now) {
    stats = {
      gap: lastEnd == null ? null : now - lastEnd,
      queued: t.pending.length,
      revision: t.revision,
      slow: [],
    }
  }
  begin(performance.now())
  function instrument(obj, key, tag, step) {
    const fn = obj?.[key]
    if (typeof fn !== 'function') return
    obj[key] = function (...a) {
      const prev = current
      if (key === 'renderBufferDirect')
        current = a[4]?.name || a[4]?.parent?.name || a[3]?.type
      const start = performance.now()
      const value = fn.apply(this, a)
      const ms = performance.now() - start
      stats[tag] = (stats[tag] || 0) + ms
      if (step) step(a, ms)
      if (ms >= 3 && stats.slow.length < 32)
        stats.slow.push([key, +ms.toFixed(2), current])
      current = prev
      return value
    }
  }
  for (const [o, k, n] of [
    [g.input, 'update', 'input'],
    [g.world, 'step', 'physics'],
    [g.vehicle, 'update', 'car'],
    [t, 'update', 'terrain'],
    [t, 'buildNext', 'build'],
    [g.scatter, 'update', 'scatter'],
    [g.convoys, 'update', 'convoys'],
    [g.dayTraffic, 'update', 'traffic'],
    [t.surface, 'update', 'sand'],
    [g.minimap, 'update', 'map'],
    [g.hud, 'update', 'hud'],
    [g, 'eventUpdate', 'event'],
    [g, 'updatePressure', 'pressure'],
    [d, 'frameBudget', 'budget'],
    [g, 'onResize', 'resize'],
    [g.rig, 'setSize', 'rigSize'],
    [r, 'setDrawingBufferSize', 'bufferSize'],
    [g.photo, 'setSize', 'photoSize'],
    [g.rig, 'update', 'light'],
    [d, 'field', 'field'],
    [d, 'ruts', 'ruts'],
    [d, 'draw', 'draw'],
    [r, 'render', 'render'],
    [r, 'renderBufferDirect', 'direct'],
  ])
    instrument(o, k, n)
  const add = (k, value = 1) => {
    stats[k] = (stats[k] || 0) + value
  }
  instrument(d, 'heights', 'collision', ([tile]) => add('grids'))
  const h = d.heights
  d.heights = function (tile, ...args) {
    if (!tile.heights) add('missingRows', 65 - (tile.progress || 0))
    return h.call(this, tile, ...args)
  }
  if (r.isWebGLRenderer) {
    const gl = r.getContext()
    for (const key of ['bufferData', 'bufferSubData'])
      instrument(gl, key, 'buffers', (a) => {
        const i = key === 'bufferData' ? 1 : 2,
          src = a[i]
        add('bufferCalls')
        add(
          'bytes',
          typeof src === 'number'
            ? src
            : a[i + 2]
              ? a[i + 2] * src.BYTES_PER_ELEMENT
              : src.byteLength,
        )
      })
    for (const key of [
      'texImage2D',
      'texSubImage2D',
      'texStorage2D',
      'generateMipmap',
    ])
      instrument(gl, key, 'textures', () => add('textureCalls'))
    for (const key of [
      'drawElements',
      'drawElementsInstanced',
      'drawArrays',
      'drawArraysInstanced',
    ])
      instrument(gl, key, 'gpuDraw', () => add('calls'))
    for (const key of [
      'getParameter',
      'getError',
      'getProgramInfoLog',
      'getShaderInfoLog',
      'getProgramParameter',
      'getShaderParameter',
      'checkFramebufferStatus',
      'getUniformLocation',
      'getAttribLocation',
      'getActiveUniform',
    ])
      instrument(gl, key, 'queries', () => add('queryCalls'))
  } else {
    const q = r.backend.device.queue
    instrument(q, 'writeBuffer', 'buffers', (a) => {
      const unit = a[2].BYTES_PER_ELEMENT || 1
      add('bufferCalls')
      add(
        'bytes',
        a[4] == null ? a[2].byteLength - (a[3] || 0) * unit : a[4] * unit,
      )
    })
    for (const key of ['writeTexture', 'copyExternalImageToTexture'])
      instrument(q, key, 'textures', () => add('textureCalls'))
    instrument(r.backend, 'draw', 'gpuDraw', () => add('calls'))
    instrument(q, 'submit', 'submit')
  }
  function end() {
    if (lastEnd == null) {
      stats.heading = [g.forward.x, g.forward.z]
      stats.surveyed = [...t.chunks.values()]
        .filter((tile) => tile.progress && !tile.collider)
        .map((tile) => [tile.cx, tile.cz, tile.progress])
    }
    const p = g.curPos
    stats.position = [p.x, p.y, p.z].map((v) => +v.toFixed(2))
    stats.tileChanges = t.revision - stats.revision
    for (const k in stats)
      if (typeof stats[k] === 'number') stats[k] = +stats[k].toFixed(2)
    lastEnd = performance.now()
    return stats
  }
  return { begin, end }
}
