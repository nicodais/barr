// Optional instrumentation for endurance.py. Count explicit allocations at
// the API boundary, without a strong reference to textures. These estimates
// exclude browser swap chains, driver padding, shader caches and decoded
// source images. Use to compare the same drive, not as a tab memory reading.
;(() => {
  const sizes = new WeakMap()
  const bins = new Map()
  let bytes = 0,
    peak = 0,
    multisampled = 0
  const release = (t) => {
    const allocation = sizes.get(t)
    if (!allocation) return
    const { size, key } = allocation
    bytes -= size
    const n = bins.get(key)
    if (n === 1) bins.delete(key)
    else bins.set(key, n - 1)
    sizes.delete(t)
  }
  const record = (t, key, size, samples = 1) => {
    if (!t) return
    release(t)
    bytes += size
    sizes.set(t, { size, key })
    bins.set(key, (bins.get(key) || 0) + 1)
    peak = Math.max(peak, bytes)
    if (samples > 1) multisampled++
  }
  function after(cls, method, observe) {
    if (!cls) return
    const apply = cls.prototype[method]
    cls.prototype[method] = function (...args) {
      const result = apply.apply(this, args)
      observe.call(this, result, ...args)
      return result
    }
  }
  after(window.GPUDevice, 'createTexture', (t) => {
    const block = /^(astc-4x4|bc7-|etc2-rgba8)/.test(t.format)
    const stride = block ? 1 : t.format.includes('16float') ? 8 : 4
    record(
      t,
      [t.format, t.width, t.height, t.depthOrArrayLayers, t.mipLevelCount].join(
        '/',
      ),
      t.width *
        t.height *
        t.depthOrArrayLayers *
        t.sampleCount *
        stride *
        (t.mipLevelCount > 1 ? 4 / 3 : 1),
      t.sampleCount,
    )
  })
  after(window.GPUTexture, 'destroy', function () {
    release(this)
  })
  const GL = window.WebGL2RenderingContext
  after(GL, 'texStorage2D', function (_, target, levels, format, w, h) {
    const cube = target === this.TEXTURE_CUBE_MAP
    const tex = this.getParameter(
      cube ? this.TEXTURE_BINDING_CUBE_MAP : this.TEXTURE_BINDING_2D,
    )
    record(
      tex,
      [format, w, h, cube ? 6 : 1, levels].join('/'),
      w *
        h *
        // ASTC 4x4, BC7 and ETC2 RGBA8, each in linear and sRGB variants.
        ([0x93b0, 0x93d0, 0x8e8c, 0x8e8d, 0x9278, 0x9279].includes(format)
          ? 1
          : format === this.RGBA16F
            ? 8
            : 4) *
        (cube ? 6 : 1) *
        (levels > 1 ? 4 / 3 : 1),
    )
  })
  after(GL, 'deleteTexture', (_, t) => release(t))
  after(GL, 'renderbufferStorageMultisample', function (_, target, count) {
    if (count > 1) multisampled++
  })
  window.textureBudget = (detail = false) => ({
    allocatedMiB: +(bytes / 1048576).toFixed(2),
    peakMiB: +(peak / 1048576).toFixed(2),
    multisampled,
    ...(detail ? { textures: Object.fromEntries(bins) } : {}),
  })
})()
