// Resolve coarse-pointer devices before allocating any render targets.
export const mobile =
  typeof matchMedia !== 'undefined' && matchMedia('(pointer:coarse)').matches
export const limited =
  mobile &&
  ((navigator.deviceMemory || 6) <= 4 ||
    (navigator.hardwareConcurrency || 6) <= 4)

// Keep the original draw-distance budget on Auto. Spend any headroom
// on the road and vehicle, with Low still available to the frame watchdog.
export function autoTier(cores, ratio, discarded) {
  return !limited && cores >= 6 && ratio > 1 && !discarded ? 'medium' : 'low'
}

export function profile(tier, settings, base) {
  if (!mobile) {
    if (tier === 'high' && globalThis.window?.Desert?.ultra)
      return {
        ...base,
        maxPixelRatio: 2.25,
        shadowMapSize: 3072,
        viewDistance: 1100,
        lodDistances: [310, 570, 906],
        scatterDensity: 1.22,
        chunkBudget: 3,
      }
    return base
  }
  const high = tier === 'high',
    low = tier === 'low',
    compact = low || (!high && settings?.quality === 'auto')
  // Low and medium use the terrain horizon map and vehicle contact shadow.
  // Keep the high option available for phones with sufficient headroom.
  return {
    ...base,
    shadows: high,
    shadowMapSize: 1024,
    viewDistance: high ? 640 : compact ? 448 : 512,
    lodDistances: high
      ? [160, 290, 460]
      : compact
        ? [120, 226, 334]
        : [140, 260, 391],
    maxPixelRatio: limited
      ? low
        ? 1
        : 1.15
      : high
        ? 1.65
        : low
          ? 1
          : compact
            ? 1.32
            : 1.38,
    scatterDensity: high ? 0.8 : compact ? 0.38 : 0.55,
    chunkBudget: 1,
    maxDust: Math.min(base.maxDust, high ? 200 : 130),
    convoys: high ? 2 : 1,
  }
}

export function drawingRatio(w, h, ratio) {
  const r = Math.min(window.devicePixelRatio || 1, ratio)
  return mobile
    ? Math.min(r, Math.sqrt((limited ? 380000 : 620000) / Math.max(1, w * h)))
    : r
}

// Don't allow a slow mobile GPU to queue seconds of work (and retained
// command buffers). Leave the simulation's fixed step and input intact.
export function pacer(onPhone, raf = (cb) => requestAnimationFrame(cb)) {
  let queued = 0,
    callback,
    due = 0
  const interval = 1000 / 30
  function tick(t) {
    if (queued >= 2 || t + 0.85 < due) {
      raf(tick)
      return
    }
    due = (due && t - due < interval ? due : t) + interval
    callback(t)
  }
  return {
    next(fn) {
      if (!onPhone) return raf(fn)
      callback = fn
      return raf(tick)
    },
    submitted(queue) {
      if (!onPhone || !queue || queued >= 2) return
      queued++
      const release = () => {
        queued--
      }
      queue.onSubmittedWorkDone().then(release, release)
    },
  }
}

// Keep the colour and close-up sand maps intact. Reduce the secondary
// texture working set before either backend allocates its mip chains.
export function resizeMap(map) {
  if (!mobile) return map
  const image = map.image
  const scale = 512 / Math.max(image.width, image.height)
  if (scale >= 1) return map
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.width * scale))
  canvas.height = Math.max(1, Math.round(image.height * scale))
  const context = canvas.getContext('2d')
  if (!context) return map
  context.imageSmoothingQuality = 'high'
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  map.image = canvas
  map.needsUpdate = true
  return map
}

const shared = new Map()
export function wallMap(loader, key) {
  if (!shared.has(key)) {
    shared.set(
      key,
      loader
        .loadAsync(window.shamalAsset('/textures/rock_wall_08-' + key + '.jpg'))
        .then((map) => (key === 'color' ? map : resizeMap(map))),
    )
  }
  return shared.get(key)
}

// A 30 Hz paced frame is healthy at 33.3 ms. The desktop watchdog expects
// 22 ms and would always demote a perfectly steady phone. Use longer
// windows to recover resolution than to drop it, and do not charge a
// background tab or a single pipeline compilation against the next run.
export function renderBudget(onPhone) {
  const scales = [1, 0.89, 0.79, 0.7, 0.625]
  let elapsed = 0,
    frames = 0,
    slow = 0,
    steady = 0,
    warm = 2.4
  let blocked = false,
    previous = false,
    stumbles = 0
  const stats = { level: 0, changes: 0, average: 0, probation: 0 }
  function reset(seconds) {
    frames = elapsed = slow = steady = 0
    warm = seconds
  }
  function scale(g) {
    return onPhone && g?.settings.quality === 'auto' && !g.photo?.active
      ? scales[stats.level]
      : 1
  }
  function ratio(g, w, h, max) {
    const base = drawingRatio(w, h, max)
    const f = scale(g)
    // Keep at least 185k pixels unless the viewport itself is smaller.
    return f === 1
      ? base
      : Math.max(
          base * f,
          Math.min(base, Math.sqrt(185000 / Math.max(1, w * h))),
        )
  }
  function sample(g, dt, hidden = false) {
    const auto = g.settings.quality === 'auto'
    if (!onPhone) return g.watchdog.sample(dt, g.tier, !auto)
    const photo = !!g.photo?.active
    const paused =
      hidden || photo || g.choosing || g.paused || g.highlights?.active
    if (!auto || photo !== previous) {
      const old = stats.level
      if (!auto) {
        stats.level = 0
        stumbles = stats.probation = 0
      }
      previous = photo
      reset(1.8)
      if (old) g.onResize()
      return null
    }
    if (paused) {
      if (!blocked) reset(1.8)
      blocked = true
      return null
    }
    if (blocked || dt <= 0 || !Number.isFinite(dt)) {
      blocked = false
      return null
    }
    if (warm > 0) {
      warm -= dt
      return null
    }
    // Clip individual outliers, but retain repeated misses and queue stalls.
    elapsed += Math.min(0.106, dt)
    frames++
    if (elapsed < 1.28) return null
    const avg = (stats.average = (elapsed * 1000) / frames)
    frames = elapsed = 0
    slow = avg > 38 ? slow + 1 : 0
    steady = avg < 34.45 ? steady + 1 : 0
    const severe = avg > 50
    if (stats.probation) stats.probation--
    if (slow >= (severe ? 1 : 2)) {
      if (stats.probation) stumbles = Math.min(3, stumbles + 1)
      stats.probation = 0
      reset(1.44)
      if (stats.level >= scales.length - 1) return null
      stats.changes++
      stats.level++
      // The medium Auto profile has the same terrain radius as Low.
      // Different DPR caps can already supply most of the desired reduction.
      // A large tablet with an equal pixel budget must still scale down.
      if (g.tier === 'medium' && stats.level === 2) {
        const { clientWidth: w, clientHeight: h } = g.rig.renderer.domElement
        const f =
          ratio(g, w, h, g.rig.maxPixelRatio) /
          Math.max(0.01, drawingRatio(w, h, 1))
        stats.level = f >= 0.945 ? 0 : f >= 0.848 ? 1 : 2
        return 'low'
      }
      g.onResize()
    } else if (stats.level > 0 && steady >= 10 + stumbles * 9) {
      // Recover in single steps. A failed probe backs off for up to 47 s.
      reset(1.6)
      stats.changes++
      stats.probation = 5
      stats.level--
      g.onResize()
    }
    return null
  }
  return { stats, sample, scale, ratio }
}
