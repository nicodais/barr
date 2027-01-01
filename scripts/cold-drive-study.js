// Run once per fresh mobile browser with rally-study.py --cold --shots road.
// Exercise the shipped input-to-draw path for thirty seconds. Inspect scene
// submission in place of rasterization so the software GPU cannot mask CPU stalls.
;() => {
  const g = game,
    length = 900
  const advance = (tick) =>
    drive(
      1,
      1,
      tick < 80 ? 0 : 0.26 * Math.sin((tick - 80) * 0.041),
      0,
      tick > 80 && tick % 170 > 154 ? 0.63 : 0,
    )
  // --shots sweep samples actual raster submissions on the same route.
  // Never mix the GPU waits into the continuous CPU timings below.
  async function sweep() {
    const r = g.rig.renderer
    const gpu = r.isWebGPURenderer
    const api = gpu ? r.backend : r.getContext()
    const key = gpu ? 'createRenderPipeline' : 'createProgram'
    const create = api[key]
    const programs = []
    let tick = 0,
      frames = 0
    api[key] = function (...args) {
      const obj = args[0]?.object
      programs.push([
        tick,
        obj?.name,
        obj?.parent?.name,
        args[0]?.material?.type,
      ])
      return create.apply(this, args)
    }
    try {
      for (; tick < length; tick++) {
        if (tick < 4 || tick % 25 === 24) {
          await liveFrame(() => advance(tick))
          frames++
        } else advance(tick)
      }
    } finally {
      api[key] = create
    }
    return { frames, programs, pose: logbook.at(-1) }
  }
  window.stage = (kind) => {
    if (kind === 'sweep') return sweep()
    const times = new Float64Array(length),
      tags = {}
    let tick = 0,
      steps = 0,
      renders = 0,
      earlySteps = 0
    const wrap = (object, key, name) => {
      const original = object[key]
      if (typeof original !== 'function') throw Error(name)
      const trace = (tags[name] = new Float64Array(length))
      object[key] = function (...args) {
        const t = performance.now()
        const value = original.apply(this, args)
        trace[tick] += performance.now() - t
        if (name === 'physics') steps++
        return value
      }
    }
    // Count height rows that remain on the critical path when Rapier
    // actually requests a new tile, excluding speculative work.
    const demand = []
    const buildHeight = Desert.heights
    Desert.heights = function (tile, ...args) {
      if (!tile.heights)
        demand.push([tick, tile.cx, tile.cz, 65 - (tile.progress || 0)])
      return buildHeight.call(this, tile, ...args)
    }
    wrap(g.world, 'step', 'physics')
    wrap(g.vehicle, 'update', 'car')
    wrap(Desert, 'ruts', 'ruts')
    wrap(g.sandSpray, 'update', 'spray')
    wrap(g.terrain, 'update', 'terrain')
    wrap(g.rig, 'update', 'lighting')
    wrap(Desert, 'field', 'field')
    const draw = (tags.draw = new Float64Array(length))
    const t = g.terrain
    function submit(scene, camera) {
      if (camera !== g.chase.camera) return
      renders++
      t.surface.mesh.geometry.index.clearUpdateRanges()
      for (const { mesh } of t.chunks.values())
        mesh?.geometry.index?.clearUpdateRanges()
    }
    for (; tick < length; tick++) {
      const begin = performance.now()
      advance(tick)
      const prep = performance.now()
      inspectFrame(submit)
      const end = performance.now()
      times[tick] = end - begin
      draw[tick] = end - prep
      if (tick === 0) earlySteps = steps
    }
    if (renders !== length || steps < length || !earlySteps)
      throw Error('Missing simulation or submissions')
    const fmt = (v) => +v.toFixed(2)
    const range = (from, to) => {
      const sorted = times.slice(from, to).sort()
      return [
        sorted.filter((t) => t > 1000 / 30).length,
        sorted.filter((t) => t > 50).length,
        fmt(sorted[Math.ceil(0.95 * sorted.length) - 1]),
        fmt(sorted.at(-1)),
        fmt(sorted.reduce((a, b) => a + b)),
      ]
    }
    const groups = {}
    for (const [name, trace] of Object.entries(tags)) {
      const sorted = trace.slice().sort()
      groups[name] = [
        trace[0],
        Math.max(...trace.subarray(1, 30)),
        sorted[854],
        sorted[890],
        sorted.at(-1),
        sorted.reduce((a, b) => a + b),
      ].map(fmt)
    }
    return {
      steps,
      earlySteps,
      renders,
      first: fmt(times[0]),
      demand,
      groups,
      one: range(0, 30),
      five: range(30, 150),
      middle: range(150, 450),
      last: range(450, length),
      full: range(0, length),
      pose: logbook.at(-1),
    }
  }
}
