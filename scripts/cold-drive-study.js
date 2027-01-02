// Run once per fresh mobile browser with rally-study.py --cold --shots road.
// Exercise the shipped input-to-draw path for thirty seconds. Inspect scene
// submission in place of rasterization so the software GPU cannot mask CPU stalls.
;() => {
  const g = game,
    full = 900
  // The original input pushes against a solid object from tick 500.
  // Keep that collision case and add a second route that steers clear.
  let detour = false
  const advance = (tick, hz = 30) =>
    drive(
      1,
      1,
      tick < 80
        ? 0
        : detour && tick >= 370 && tick < 510
          ? 0
          : 0.26 * Math.sin((tick - 80) * 0.041),
      0,
      tick > 80 && tick % 170 > 154 ? 0.63 : 0,
      hz,
    )
  // Record contacts, compression, sink, load and sand cut on each wheel
  // outside the timers. Quantize like load-study.js and export once.
  const width = 8
  const wheels = new Int32Array(full * g.vehicle.wheels.length * width)
  function tyres(tick) {
    const v = g.vehicle
    let j = tick * v.wheels.length * width
    for (let i = 0; i < v.wheels.length; i++) {
      const ray = v.wheels[i],
        s = v.soil.wheels[i]
      wheels[j++] = Number(ray.contact)
      wheels[j++] = Math.round(ray.contactX * 1e4)
      wheels[j++] = Math.round(ray.contactZ * 1e4)
      wheels[j++] = Math.round(ray.compression * 1e4)
      wheels[j++] = Math.round(v.sandSink[i] * 1e4)
      wheels[j++] = Math.round(s.press * 1e4)
      wheels[j++] = Math.round(s.cut * 1e4)
      wheels[j++] = Math.round(s.shear * 1e4)
    }
  }
  function exportWheels(length) {
    const values = wheels.subarray(0, length * g.vehicle.wheels.length * width)
    if (!values.some((v) => v)) throw Error('No suspension samples')
    if (detour && logbook.slice(450).filter((v) => v[3] > 10).length < 400)
      throw Error('Moving route blocked before the last fifteen seconds ended')
    window.wheelLog = JSON.stringify(Array.from(values))
  }
  function summary(times) {
    const a = [...times].sort((a, b) => a - b)
    return {
      count: a.length,
      p95: +a[Math.ceil(0.95 * a.length) - 1].toFixed(2),
      peak: +a.at(-1).toFixed(2),
      over50: a.filter((v) => v > 50).length,
      over100: a.filter((v) => v > 100).length,
      total: +a.reduce((sum, v) => sum + v, 0).toFixed(2),
    }
  }
  // Keep the original 40-draw sweep. For "sampled" add the two callbacks
  // at the wagon's first Fossil Rock crossing. Only time actual submissions.
  async function sweep(sampled) {
    let tick = 0,
      stats
    const samples = [],
      demand = [],
      crossings = []
    const finish = watchPrograms(g, () => tick)
    const heights = Desert.heights
    Desert.heights = function (tile, ...args) {
      if (crossings.at(-1) !== tick) crossings.push(tick)
      if (!tile.heights)
        demand.push([tick, tile.cx, tile.cz, 65 - (tile.progress || 0)])
      return heights.call(this, tile, ...args)
    }
    try {
      for (; tick < full; tick++) {
        if (
          tick < 4 ||
          tick % 25 === 24 ||
          (sampled && (tick === 35 || tick === 36))
        ) {
          const start = performance.now()
          await liveFrame(() => advance(tick))
          samples.push([tick, performance.now() - start])
        } else advance(tick)
        tyres(tick)
      }
    } finally {
      Desert.heights = heights
      stats = finish()
    }
    exportWheels(full)
    const edge = crossings[0]
    const atEdge = samples.filter(([i]) => i === edge || i === edge + 1)
    if (sampled && atEdge.length !== 2)
      throw Error(
        'Sampled route must include the first crossing and following tick',
      )
    return {
      frames: samples.length,
      programs: stats.builds.map(([i, , , name, parent, material]) => [
        i,
        name,
        parent,
        material,
      ]),
      ...stats,
      demand,
      crossings,
      crossing: atEdge,
      full: summary(samples.map((s) => s[1])),
      last: summary(samples.filter((s) => s[0] >= 450).map((s) => s[1])),
      samples: samples.map(([i, t]) => [i, +t.toFixed(2)]),
      pose: logbook.at(-1),
    }
  }
  window.stage = (kind) => {
    detour = kind === 'detour' || kind === 'detour-sampled'
    if (kind === 'detour-sampled') return sweep(true)
    if (kind === 'sweep' || kind === 'sampled') return sweep(kind === 'sampled')
    // Repeat a low-cadence launch with the same capped delta as a slow
    // software GPU. Time the full CPU callback at the first collider swap
    // and the following frame, when the mesh queue can grow.
    const slow = kind === 'crossing' || kind === 'breakdown'
    const length = slow ? 48 : full
    const crossings = []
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
      if (!crossings.length || crossings.at(-1) !== tick) crossings.push(tick)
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
    if (kind === 'breakdown') {
      for (const key of [
        'input',
        'view',
        'chase',
        'scatter',
        'birds',
        'wildlife',
        'camels',
        'convoys',
        'dayTraffic',
        'plumes',
        'dust',
        'grains',
        'avalanche',
        'tracks',
        'minimap',
        'hud',
        'contactShadow',
        'audio',
      ]) {
        if (g[key]?.update) wrap(g[key], 'update', key)
      }
      wrap(g.terrain.surface, 'update', 'sand')
      wrap(g, 'eventUpdate', 'event')
      wrap(Desert, 'frameBudget', 'budget')
      wrap(g, 'onResize', 'resize')
      wrap(g.rig, 'setSize', 'rigSize')
      wrap(g.rig.renderer, 'setDrawingBufferSize', 'bufferSize')
      wrap(g.photo, 'setSize', 'photoSize')
      wrap(Desert, 'drift', 'drift')
    }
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
      advance(tick, slow ? 12 : 30)
      const prep = performance.now()
      inspectFrame(submit)
      const end = performance.now()
      times[tick] = end - begin
      draw[tick] = end - prep
      tyres(tick)
      if (tick === 0) earlySteps = steps
    }
    exportWheels(length)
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
        sorted[Math.ceil(length * 0.95) - 1],
        sorted[Math.ceil(length * 0.99) - 1],
        sorted.at(-1),
        sorted.reduce((a, b) => a + b),
      ].map(fmt)
    }
    if (slow && !crossings.length) throw Error('No terrain crossing')
    const edge = crossings[0]
    const crossing =
      edge == null
        ? null
        : {
            tick: edge,
            work: [...times.slice(edge, edge + 2)].map(fmt),
            terrain: [...tags.terrain.slice(edge, edge + 2)].map(fmt),
            position: logbook[edge].slice(0, 3),
          }
    return {
      crossing,
      ...(kind === 'breakdown' && {
        breakdown: Object.fromEntries(
          Object.entries(tags).map(([key, values]) => [
            key,
            [...values.slice(edge, edge + 2)].map(fmt),
          ]),
        ),
      }),
      steps,
      earlySteps,
      renders,
      first: fmt(times[0]),
      phases: {
        full: summary(times),
        last: slow ? null : summary(times.subarray(450)),
      },
      ticks: Array.from(times, fmt),
      demand,
      groups,
      one: range(0, 30),
      five: range(30, 150),
      middle: slow ? null : range(150, 450),
      last: slow ? null : range(450, length),
      over100: times.filter((v) => v > 100).length,
      full: range(0, length),
      pose: logbook.at(-1),
    }
  }
}
