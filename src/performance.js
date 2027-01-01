// Resolve coarse-pointer devices before allocating any render targets.
export const mobile =
  typeof matchMedia !== 'undefined' && matchMedia('(pointer:coarse)').matches
// The recovery URL also works outside Chromium, where wasDiscarded is absent.
// A recovery run leaves the player's saved quality preference intact.
export const safeGraphics =
  globalThis.document?.wasDiscarded === true ||
  new URLSearchParams(globalThis.location?.search).get('graphics') === 'safe' ||
  globalThis.location?.hash === '#safe'
export const limited =
  safeGraphics ||
  (globalThis.navigator?.deviceMemory || 8) <= 4 ||
  (mobile && (globalThis.navigator?.hardwareConcurrency || 6) <= 4)

// Each dust slot can launch 30 ballistic grains. Reserve the largest
// selectable ring once, including a possible quality change mid-drive.
const phoneDust = 130
const highDust = 200
export const grainCapacity = mobile
  ? 30 * (limited ? phoneDust : highDust)
  : 9600

export function desktopTier(cores) {
  if (limited || cores <= 4) return 'low'
  return globalThis.window?.Desert?.ultra ? 'high' : 'medium'
}

// Keep the original draw-distance budget on Auto. Spend any headroom
// on the road and vehicle, with Low still available to the frame watchdog.
export function autoTier(cores, ratio, discarded) {
  return !limited && cores >= 6 && ratio > 1 && !discarded ? 'medium' : 'low'
}

export function profile(tier, settings, base) {
  if (!mobile) {
    if (limited)
      return {
        ...base,
        shadows: false,
        maxPixelRatio: 1,
        shadowMapSize: 512,
        viewDistance: 520,
        lodDistances: [140, 280, 430],
        scatterDensity: Math.min(0.45, base.scatterDensity),
        chunkBudget: 1,
      }
    if (tier === 'high' && globalThis.window?.Desert?.ultra)
      return {
        ...base,
        maxPixelRatio: 2,
        shadowMapSize: 2048,
        viewDistance: 1100,
        lodDistances: [310, 570, 906],
        scatterDensity: 1.22,
        chunkBudget: 3,
      }
    return base.shadowMapSize > 1536 ? { ...base, shadowMapSize: 1536 } : base
  }
  const high = tier === 'high' && !limited,
    low = tier === 'low',
    compact = limited || low || (!high && settings?.quality === 'auto')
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
    maxDust: Math.min(base.maxDust, high ? highDust : phoneDust),
    convoys: high ? 2 : 1,
  }
}

// Bound both dimensions *before* creating the canvas, HDR and depth buffers.
// DPR alone can otherwise turn a 4K display into an 8K render target.
export function pixelLimit(phone, constrained, ultra, ratio) {
  if (phone) return constrained ? 320000 : 520000
  if (constrained) return 921600
  if (ultra && ratio >= 2) return 3200000
  return ratio <= 1 ? 1120000 : ratio >= 2 ? 2073600 : 1650000
}

export function drawingRatio(w, h, ratio) {
  const pixels = pixelLimit(mobile, limited, window.Desert?.ultra, ratio)
  return Math.min(
    window.devicePixelRatio || 1,
    ratio,
    Math.sqrt(pixels / Math.max(1, w * h)),
    4096 / Math.max(1, w, h),
  )
}

// An automatic resolution change only changes DPR. Reading clientWidth
// after the HUD updates can synchronously lay out the entire document.
// Both Three renderers report the last logical size (before DPR scaling).
// Genuine resize events always remeasure the canvas in the game handler.
const viewport = {
  set(width, height) {
    this.clientWidth = width
    this.clientHeight = height
    return this
  },
}
export function renderSize(renderer) {
  return renderer.getSize?.(viewport) || renderer.domElement
}

// Never reallocate a swap chain for a duplicate resize event.
export function resizeRenderer(r, width, height, ratio) {
  if (!width || !height) return
  const canvas = r.domElement
  if (
    canvas.width === Math.floor(width * ratio) &&
    canvas.height === Math.floor(height * ratio) &&
    r.getPixelRatio() === ratio
  )
    return
  r.setDrawingBufferSize(width, height, ratio)
}

// Don't allow a slow GPU to queue seconds of work (and retained
// command buffers). Leave the simulation's fixed step and input intact.
export function pacer(
  onPhone,
  raf = (cb) => requestAnimationFrame(cb),
  adaptive = onPhone && !safeGraphics,
) {
  let queued = 0,
    callback,
    due = 0
  const capacity = limited ? 1 : 2
  let fast = adaptive,
    last,
    stable = 0,
    misses = 0,
    backoff = 0,
    probe = 0
  // Schedule from the display clock. A fast phone can poll input on
  // every 60 Hz refresh. Back off after repeated stalls but leave single
  // expensive tiles and the first shader compile out of the decision.
  function tick(t) {
    if (queued >= capacity || (onPhone && t + 0.85 < due)) {
      raf(tick)
      return
    }
    if (onPhone) {
      const elapsed = t - last
      last = t
      if (adaptive && elapsed > 0 && elapsed < 240) {
        if (fast) {
          misses = Math.max(0, misses + (elapsed > 24 ? 3 : -1))
          if (misses >= 12) {
            if (t < probe) backoff = Math.min(3, backoff + 1)
            fast = false
            due = stable = misses = 0
          } else if (t >= probe) backoff = 0
        } else {
          stable = elapsed < 37 ? stable + elapsed : Math.max(0, stable - 500)
          // Retry only after stable delivery. Leave progressively more
          // time between probes on thermally constrained devices.
          if (stable > 10000 * (1 << backoff)) {
            fast = true
            due = stable = 0
            probe = t + 2500
          }
        }
      }
      const interval = 1000 / (fast ? 60 : 30)
      due = (due && t - due < interval ? due : t) + interval
    }
    callback(t)
  }
  return {
    get target() {
      return onPhone ? (fast ? 60 : 30) : 0
    },
    next(fn) {
      callback = fn
      return raf(tick)
    },
    submitted(queue) {
      if (!queue || queued >= capacity) return
      queued++
      const release = () => {
        queued--
      }
      queue.onSubmittedWorkDone().then(release, release)
    },
  }
}

// Resize before uploading and generating mipmaps. Keep the fine sand
// normals at their original resolution on devices with enough memory.
export function resizeMap(map, limit = limited ? 384 : mobile ? 512 : 768) {
  const image = map.image
  const scale = limit / Math.max(image.width, image.height)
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

export function resizeScan(map, scan, layer) {
  if (scan === 'bark_brown_02' || layer === 'roughness')
    return resizeMap(map, limited ? 256 : 512)
  if (scan === 'rock_wall_08')
    return resizeMap(map, limited ? 384 : mobile ? 512 : 768)
  if (layer === 'color' && (mobile || limited))
    return resizeMap(map, limited ? 512 : 768)
  if (limited) return resizeMap(map, 640)
  return map
}

// The terrain shader and the scenery kit use the same scan. Reuse the
// engine's Texture object, not just the browser's decoded JPEG.
export async function surfaceMap(scan, key) {
  const map = window.Desert.map(scan, key)
  await map.shamalReady
  return map
}

const shared = new Map()
export function wallMap(loader, key) {
  if (globalThis.window?.Desert?.map) return surfaceMap('rock_wall_08', key)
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
  // Don't wait out the usual warm-up and two full quality windows on
  // phones already missing most refreshes. Ignore the first three frames
  // and isolated compilation spikes. User-selected quality is unchanged.
  let opening = 0,
    misses = 0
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
    if (opening < 15) {
      opening++
      if (opening > 3 && dt > 0.042) misses++
      if (opening === 15 && misses >= 9 && stats.level === 0) {
        stats.changes++
        stats.level = 1
        reset(1.44)
        g.onResize(true)
        return null
      }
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
        const { clientWidth: w, clientHeight: h } = renderSize(g.rig.renderer)
        const f =
          ratio(g, w, h, g.rig.maxPixelRatio) /
          Math.max(0.01, drawingRatio(w, h, 1))
        stats.level = f >= 0.945 ? 0 : f >= 0.848 ? 1 : 2
        return 'low'
      }
      g.onResize(true)
    } else if (stats.level > 0 && steady >= 10 + stumbles * 9) {
      // Recover in single steps. A failed probe backs off for up to 47 s.
      reset(1.6)
      stats.changes++
      stats.probation = 5
      stats.level--
      g.onResize(true)
    }
    return null
  }
  return { stats, sample, scale, ratio }
}
