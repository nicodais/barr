// A moving tyre changes a few strips of the RGBA sand maps. Keep their
// full resolution and send contiguous rows, without a second image, a GPU
// readback or changes to WebGL's unpack state. Both maps are square.
export class SandRows {
  constructor(map) {
    this.map = map
    this.data = map.image.data
    this.dirty = new Uint8Array(map.image.height)
    this.bands = new Uint16Array(8)
    this.full = true
    this.version = map.version
    this.target = null
  }

  // Called just before a known partial update increments texture.version.
  // Any untracked write (clear, recentre, replay, etc.) takes precedence,
  // even if the renderer skipped several simulation frames in between.
  stage() {
    if (this.version !== this.map.version) this.full = true
    this.version = this.map.version + 1
  }

  ranges(target, image) {
    const { dirty, bands, map } = this
    const n = dirty.length
    const reset =
      this.full ||
      this.version !== map.version ||
      target !== this.target ||
      image?.data !== this.data ||
      image?.width !== n ||
      image?.height !== n
    this.version = map.version
    this.target = target
    this.full = false
    let count = 0,
      rows = 0
    if (!reset) {
      // A height also affects each adjacent row's normal. Include the
      // wrapped neighbours of the finer, repeating tread map.
      let start = -1,
        end = 0
      for (let j = 0; j < n; j++) {
        if (
          !dirty[j] &&
          !dirty[j ? j - 1 : n - 1] &&
          !dirty[j + 1 === n ? 0 : j + 1]
        )
          continue
        if (start < 0) start = j
        else if (j > end + 4) {
          bands[count++] = start
          bands[count++] = end
          rows += end - start
          start = j
          if (count === bands.length) break
        }
        end = j + 1
      }
      if (start >= 0 && count < bands.length) {
        bands[count++] = start
        bands[count++] = end
        rows += end - start
      } else count = 0
    }
    dirty.fill(0)
    // Use the normal full path when fragmented or nearly full.
    return rows * 4 >= n * 3 ? 0 : count
  }

  webgl(target, image, gl, state, format, type) {
    const count = this.ranges(target, image)
    const stride = image.width * 4
    for (let i = 0; i < count; i += 2) {
      const y = this.bands[i],
        end = this.bands[i + 1]
      state.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        0,
        y,
        image.width,
        end - y,
        format,
        type,
        this.data.subarray(y * stride, end * stride),
      )
    }
    return count > 0
  }

  webgpu(target, image, queue) {
    const count = this.ranges(target, image)
    if (!count) return false
    const bytesPerRow = image.width * 4
    for (let i = 0; i < count; i += 2) {
      const y = this.bands[i],
        end = this.bands[i + 1]
      queue.writeTexture(
        { texture: target, origin: { x: 0, y } },
        this.data.subarray(y * bytesPerRow, end * bytesPerRow),
        { bytesPerRow },
        { width: image.width, height: end - y },
      )
    }
    return true
  }
}

// A WebGL upload in the middle of the opaque pass can wait for all
// preceding draws. Submit dirty driving maps together at the start of the
// scene instead. Three still owns their versions, partial rows and lifetime.
export function stageDrivingMaps(game) {
  const { scene } = game.rig
  const { surface, sand } = game.terrain
  const maps = [
    surface.texture,
    surface.tread.map,
    game.glass.map,
    sand.uBodyMap?.value,
    sand.uReliefMap?.value,
    sand.uScatterShade?.value,
  ]
  const before = scene.onBeforeRender
  scene.onBeforeRender = function (renderer) {
    before.apply(this, arguments)
    if (!game.running || !renderer.isWebGLRenderer) return
    for (const map of maps)
      if (
        map?.version &&
        renderer.properties.get(map).__version !== map.version
      )
        renderer.initTexture(map)
  }
}

const installed = new WeakSet()
export function sandRows(renderer, bed, tread) {
  bed.texture.sandRows = new SandRows(bed.texture)
  tread.map.sandRows = new SandRows(tread.map)
  if (!renderer.isWebGPURenderer) return
  // Three owns allocation and texture lifetimes. Intercept only updates
  // of the two live, single-level RGBA8 maps on this renderer.
  const backend = renderer.backend
  if (installed.has(backend)) return
  installed.add(backend)
  const update = backend.updateTexture
  backend.updateTexture = function (map, options) {
    if (map.sandRows) {
      const target = this.get(map).texture
      if (
        target &&
        map.sandRows.webgpu(target, options.image, this.device.queue)
      )
        return
    }
    return update.call(this, map, options)
  }
}
