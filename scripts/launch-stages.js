// Diagnostic injection for launch-study.py only. Observe the real loading
// path without a forced GPU flush or a new frame between work phases.
window.traceSetup = (d) => {
  const stages = []
  const reset = []
  const timings = {}
  let active = true
  const now = () => performance.now()
  const short = (n) => Math.round(n * 10) / 10
  const track = (name, start, end, tag) => {
    const ms = end - start
    const stat =
      timings[name] || (timings[name] = { calls: 0, total: 0, max: 0 })
    stat.calls++
    stat.total += ms
    if (ms > stat.max) stat.max = ms
    if (ms >= 3 || tag)
      stages.push([name, short(start), short(ms), tag || null])
  }
  function wrap(target, key, tag, prefix = '') {
    const fn = target?.[key]
    if (typeof fn !== 'function') return
    const name = prefix + key
    const watched = function (...args) {
      // The frame profiler may retain an earlier method from the prototype.
      if (!active) return fn.apply(this, args)
      const start = now()
      const result = fn.apply(this, args)
      const label = tag ? tag(args) : null
      track(name, start, now(), label)
      if (result instanceof Promise)
        result.then(
          () => track(name + '-ready', start, now(), 'async'),
          () => {},
        )
      return result
    }
    target[key] = watched
    reset.push(() => {
      if (target[key] === watched) target[key] = fn
    })
  }
  const note = () => 'stage'
  for (const name of [
    'core',
    'paintTurn',
    'startMaps',
    'streamScenery',
    'setup',
    'buildVehicle',
    'customise',
    'discoveries',
    'landmarks',
    'sharjah',
    'deliveryDistrict',
    'prepare',
    'attach',
    'opening',
    'traffic',
    'dayRig',
    'tile',
    'approach',
    'massif',
    'forge',
  ])
    wrap(d, name, note)
  for (const name of [
    'site',
    'batchLandmark',
    'heights',
    'stitch',
    'landmarkContacts',
  ])
    wrap(d, name)
  wrap(HTMLCanvasElement.prototype, 'getContext', (args) =>
    args[0] === 'webgl2' ? 'gl' : null,
  )
  const gl = WebGL2RenderingContext.prototype
  for (const key of [
    'shaderSource',
    'compileShader',
    'linkProgram',
    'getProgramParameter',
    'getShaderParameter',
    'getShaderInfoLog',
    'getProgramInfoLog',
    'getUniformLocation',
    'getAttribLocation',
    'getActiveUniform',
    'getActiveAttrib',
    'getShaderPrecisionFormat',
    'getParameter',
    'getExtension',
    'getError',
    'getContextAttributes',
    'checkFramebufferStatus',
    'clientWaitSync',
    'bufferData',
    'texStorage2D',
    'texImage2D',
    'texSubImage2D',
    'generateMipmap',
    'compressedTexSubImage2D',
    'drawElements',
    'drawElementsInstanced',
    'fenceSync',
    'flush',
  ])
    wrap(gl, key, key === 'fenceSync' ? note : null, 'gl.')
  const opening = d.opening
  d.opening = function (g) {
    const renderer = g.rig.renderer
    wrap(renderer, 'compileAsync', note)
    wrap(renderer, 'render', ([scene]) =>
      scene === g.rig.scene
        ? 'world'
        : scene === g.photo.quadScene
          ? 'lens'
          : 'other',
    )
    wrap(
      renderer,
      'renderBufferDirect',
      ([, , geo, mat, obj]) => obj?.name || obj?.parent?.name || mat?.type,
    )
    return opening.call(this, g)
  }
  reset.push(() => {
    d.opening = opening
  })
  window.finishSetup = () => {
    const end = now()
    active = false
    for (const restore of reset.reverse()) restore()
    for (const x of Object.values(timings)) {
      x.max = short(x.max)
      x.total = short(x.total)
    }
    window.setupTimings = {
      stages: stages.sort((a, b) => a[1] - b[1]),
      timings,
      end: short(end),
    }
  }
}
