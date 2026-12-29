// Optional instrumentation for endurance.py. Count explicit allocations at
// the API boundary, without a strong reference to textures. These estimates
// exclude browser swap chains, driver padding, shader caches and decoded
// source images. Use to compare the same drive, not as a tab memory reading.
;(() => {
  const sizes = new WeakMap()
  let bytes = 0,
    peak = 0,
    multisampled = 0
  const release = (t) => {
    bytes -= sizes.get(t) || 0
    sizes.delete(t)
  }
  const record = (t, size, samples = 1) => {
    if (!t) return
    release(t)
    bytes += size
    sizes.set(t, size)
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
    const stride = t.format.includes('16float') ? 8 : 4
    record(
      t,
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
      w *
        h *
        (format === this.RGBA16F ? 8 : 4) *
        (cube ? 6 : 1) *
        (levels > 1 ? 4 / 3 : 1),
    )
  })
  after(GL, 'deleteTexture', (_, t) => release(t))
  after(GL, 'renderbufferStorageMultisample', function (_, target, count) {
    if (count > 1) multisampled++
  })
  window.textureBudget = () => ({
    allocatedMiB: +(bytes / 1048576).toFixed(2),
    peakMiB: +(peak / 1048576).toFixed(2),
    multisampled,
  })
})()
